"""
core/management/commands/link_notes.py

Walk every .md file in every active user's notes vault and use Claude Haiku
to inject wikilinks into each note's `related` frontmatter field.

For each note, the command:
  1. Builds a vault index of {title, slug, path, excerpt} for every other note.
  2. Calls Claude Haiku with the note content + index.
  3. Receives a JSON array of slugs to add to `related`.
  4. Merges new slugs into existing `related` (never removes existing links).
  5. Writes back the updated frontmatter via default_storage.

Safety invariants:
  - Never removes an existing related link, only appends.
  - Never invents slugs -- Haiku is constrained to pick from the index.
  - Skips notes with no frontmatter (backfill_frontmatter must run first).
  - Skips notes where related is already at or above --max-related (default: 10).

Usage:
    python manage.py link_notes
    python manage.py link_notes --dry-run
    python manage.py link_notes --user me@example.com
    python manage.py link_notes --batch-size 20
    python manage.py link_notes --max-related 8
"""

import json
import logging
import re
from pathlib import PurePosixPath

import anthropic
import yaml
from decouple import config
from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand

from core.notes import load_skill

logger = logging.getLogger(__name__)
User = get_user_model()

FRONTMATTER_RE = re.compile(r"^---\n(.*?)\n---\n?", re.DOTALL)
SKIP_NAMES = {"skills"}
EXCERPT_CHARS = 300


def _walk(prefix: str):
    """Yield storage-relative paths of all .md files under prefix, recursively."""
    try:
        dirs, files = default_storage.listdir(prefix)
    except OSError:
        return
    for name in sorted(files):
        if name.endswith(".md") and not name.startswith("."):
            yield f"{prefix}/{name}"
    for name in sorted(dirs):
        if not name.startswith(".") and name not in SKIP_NAMES:
            yield from _walk(f"{prefix}/{name}")


def _parse(content: str) -> tuple[dict, str]:
    m = FRONTMATTER_RE.match(content)
    if not m:
        return {}, content
    try:
        fm = yaml.safe_load(m.group(1)) or {}
        if not isinstance(fm, dict):
            return {}, content
    except yaml.YAMLError:
        return {}, content
    return fm, content[m.end() :]


def _render(fm: dict, body: str) -> str:
    yaml_text = yaml.dump(fm, default_flow_style=False, allow_unicode=True, sort_keys=False)
    return f"---\n{yaml_text}---\n\n{body.lstrip()}"


def _slug_from_path(storage_path: str) -> str:
    return PurePosixPath(storage_path).stem


def _build_index(user_root: str) -> list[dict]:
    """
    Return a list of index entries for every .md file under user_root.

    Each entry: {slug, title, path, excerpt}
    Only includes notes that have valid frontmatter (so backfill runs first).
    """
    index = []
    for storage_path in _walk(user_root):
        try:
            with default_storage.open(storage_path) as f:
                content = f.read().decode("utf-8")
        except Exception:  # nosec B112  # noqa: S112 - silently skip unreadable/missing notes; index continues
            continue

        fm, body = _parse(content)
        if not fm:
            continue

        slug = fm.get("slug") or _slug_from_path(storage_path)
        title = fm.get("title") or slug
        excerpt = body.strip()[:EXCERPT_CHARS].replace("\n", " ")

        index.append(
            {
                "slug": slug,
                "title": title,
                "path": storage_path,
                "type": fm.get("type", "note"),
                "excerpt": excerpt,
            }
        )

    return index


def _call_haiku(
    skill_text: str, note_content: str, index: list[dict], client: anthropic.Anthropic
) -> list[str]:
    """
    Ask Claude Haiku which slugs from index are relevant to link in this note.
    Returns a list of slug strings (may be empty).
    """
    index_lines = "\n".join(
        f'- slug: {e["slug"]} | title: {e["title"]} | type: {e["type"]} | excerpt: {e["excerpt"]}'
        for e in index
    )

    user_message = (
        f"Note content:\n\n{note_content}\n\n"
        f"---\n\n"
        f"Vault index ({len(index)} notes):\n\n{index_lines}"
    )

    response = client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=256,
        system=skill_text
        or (
            "Return a JSON array of slugs from the provided vault index that are "
            "genuinely relevant to the given note. Empty array if nothing applies. "
            "JSON only. No commentary."
        ),
        messages=[{"role": "user", "content": user_message}],
    )

    raw = getattr(response.content[0], "text", "").strip()

    # Strip markdown code fences if present
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0].strip()

    try:
        result = json.loads(raw)
        if isinstance(result, list):
            return [s for s in result if isinstance(s, str)]
    except json.JSONDecodeError:
        logger.warning("link_notes: invalid JSON from Haiku: %s", raw)

    return []


class Command(BaseCommand):
    help = "Inject wikilinks into notes vault .md files via Claude Haiku."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Print what would change without writing any files.",
        )
        parser.add_argument(
            "--user",
            metavar="EMAIL",
            help="Only process files for this user email (default: all active users).",
        )
        parser.add_argument(
            "--batch-size",
            type=int,
            default=50,
            metavar="N",
            help="Maximum number of notes to process per user (default: 50).",
        )
        parser.add_argument(
            "--max-related",
            type=int,
            default=10,
            metavar="N",
            help="Skip notes whose related list already has this many entries (default: 10).",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        user_email = options.get("user")
        batch_size = options["batch_size"]
        max_related = options["max_related"]

        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN -- no files will be written"))

        skill_text = load_skill("link_notes")
        if not skill_text:
            self.stderr.write(
                self.style.WARNING("link_notes skill file not found -- using built-in prompt")
            )

        client = anthropic.Anthropic(api_key=str(config("ANTHROPIC_API_KEY")))

        qs = User.objects.filter(is_active=True)
        if user_email:
            qs = qs.filter(email=user_email)

        total_checked = 0
        total_updated = 0

        for user in qs:
            user_root = f"notes/{user.email}"
            self.stdout.write(f"Building index for {user.email}...")
            index = _build_index(user_root)

            if not index:
                self.stdout.write("  no indexed notes -- skipping")
                continue

            self.stdout.write(f"  index has {len(index)} notes")

            updated, checked = self._process_user(
                user,
                user_root,
                index,
                skill_text,
                client,
                dry_run,
                batch_size,
                max_related,
            )
            total_checked += checked
            total_updated += updated
            self.stdout.write(f"{user.email}: checked {checked}, updated {updated}")

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. Total checked: {total_checked}, updated: {total_updated}"
                + (" (dry run)" if dry_run else "")
            )
        )

    def _process_user(
        self,
        user,
        user_root: str,
        index: list[dict],
        skill_text: str,
        client: anthropic.Anthropic,
        dry_run: bool,
        batch_size: int,
        max_related: int,
    ) -> tuple[int, int]:
        # Build a fast set of valid slugs for validation
        valid_slugs = {e["slug"] for e in index}
        # Build a path -> entry map for easy lookup when we need to exclude self
        path_to_slug = {e["path"]: e["slug"] for e in index}

        checked = 0
        updated = 0

        for storage_path in _walk(user_root):
            if checked >= batch_size:
                break

            checked += 1
            rel_to_root = str(PurePosixPath(storage_path).relative_to(user_root))

            try:
                with default_storage.open(storage_path) as f:
                    content = f.read().decode("utf-8")
            except Exception as exc:
                self.stderr.write(f"  skip (read error) {storage_path}: {exc}")
                continue

            fm, body = _parse(content)
            if not fm:
                self.stderr.write(f"  skip (no frontmatter) {rel_to_root}")
                continue

            existing_related = fm.get("related") or []
            if not isinstance(existing_related, list):
                existing_related = [existing_related] if existing_related else []

            if len(existing_related) >= max_related:
                logger.debug("link_notes: skip (related full) %s", rel_to_root)
                continue

            # Skip notes whose body already has a populated ## Related section.
            # These were processed in a previous run -- no need to call Haiku again.
            if re.search(r"^## Related\s*\n.*\[\[", body, re.MULTILINE | re.DOTALL):
                logger.debug("link_notes: skip (already linked) %s", rel_to_root)
                continue

            # Build the index excluding this note itself
            self_slug = path_to_slug.get(storage_path)
            note_index = [e for e in index if e["path"] != storage_path]

            try:
                suggested = _call_haiku(skill_text, content, note_index, client)
            except Exception as exc:
                self.stderr.write(f"  Haiku error for {rel_to_root}: {exc}")
                continue

            # Only accept slugs that exist in the vault; never add self
            new_slugs = [
                s
                for s in suggested
                if s in valid_slugs and s not in existing_related and s != self_slug
            ]

            if not new_slugs:
                continue

            updated += 1

            # 1. Update frontmatter related list (machine-readable)
            merged = existing_related + new_slugs
            fm["related"] = merged

            # 2. Inject [[wikilinks]] into the body so Obsidian graph picks them up.
            #    If a ## Related section exists, append only the genuinely new slugs to
            #    it. Otherwise append the whole section at the end of the body.
            related_header_re = re.compile(r"^## Related\s*\n", re.MULTILINE)
            m = related_header_re.search(body)
            if m:
                # Parse slugs already present as [[...]] in the existing section
                section_start = m.end()
                existing_wikilinks = set(re.findall(r"\[\[([^\]]+)\]\]", body[section_start:]))
                truly_new = [s for s in new_slugs if s not in existing_wikilinks]
                if truly_new:
                    insert_at = section_start
                    wikilink_line = " ".join(f"[[{s}]]" for s in truly_new) + "\n"
                    body = body[:insert_at] + wikilink_line + body[insert_at:]
            else:
                wikilink_line = " ".join(f"[[{s}]]" for s in new_slugs)
                body = body.rstrip("\n") + f"\n\n## Related\n{wikilink_line}\n"

            new_content = _render(fm, body)

            if dry_run:
                self.stdout.write(f"  would update {rel_to_root} (+related={new_slugs})")
            else:
                try:
                    if default_storage.exists(storage_path):
                        default_storage.delete(storage_path)
                    default_storage.save(storage_path, ContentFile(new_content.encode("utf-8")))
                    self.stdout.write(f"  updated {rel_to_root} (+{new_slugs})")
                except Exception as exc:
                    self.stderr.write(f"  failed to write {storage_path}: {exc}")

        return updated, checked

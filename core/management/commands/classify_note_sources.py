"""
core/management/commands/classify_note_sources.py

Walk every .md file in every active user's notes vault and classify note
authorship provenance without renaming files.

The command looks for explicit section markers in the markdown body:

    [source::human]
    [source::ai]
    [source::reviewed]

Classification rules:
  - reviewed present -> source_mix: reviewed
  - human + ai present -> source_mix: mixed
  - ai only present -> source_mix: ai_only
  - human only present -> source_mix: human_only
  - no markers -> leave existing source_mix unchanged unless --default-missing

Usage:
    python manage.py classify_note_sources
    python manage.py classify_note_sources --dry-run
    python manage.py classify_note_sources --user me@example.com
    python manage.py classify_note_sources --default-missing human_only
"""

import re
from pathlib import PurePosixPath

import yaml
from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError

User = get_user_model()

FRONTMATTER_RE = re.compile(r"^---\n(.*?)\n---\n?", re.DOTALL)
SOURCE_MARKER_RE = re.compile(r"^\[source::(human|ai|reviewed)\]\s*$", re.MULTILINE)
SKIP_NAMES = {"skills"}
SOURCE_CHOICES = {"human_only", "ai_only", "mixed", "reviewed"}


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
    """Return (frontmatter_dict, body_text). frontmatter_dict is {} if absent or unparseable."""
    match = FRONTMATTER_RE.match(content)
    if not match:
        return {}, content
    try:
        frontmatter = yaml.safe_load(match.group(1)) or {}
        if not isinstance(frontmatter, dict):
            return {}, content
    except yaml.YAMLError:
        return {}, content
    return frontmatter, content[match.end() :]


def _render(frontmatter: dict, body: str) -> str:
    yaml_text = yaml.dump(
        frontmatter, default_flow_style=False, allow_unicode=True, sort_keys=False
    )
    return f"---\n{yaml_text}---\n\n{body.lstrip()}"


def _classify_source_mix(body: str) -> str | None:
    markers = set(SOURCE_MARKER_RE.findall(body))

    if "reviewed" in markers:
        return "reviewed"
    if "human" in markers and "ai" in markers:
        return "mixed"
    if "ai" in markers:
        return "ai_only"
    if "human" in markers:
        return "human_only"
    return None


class Command(BaseCommand):
    help = "Classify note authorship provenance and write source_mix to frontmatter."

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
            "--default-missing",
            metavar="VALUE",
            choices=sorted(SOURCE_CHOICES),
            help="Set source_mix to this value when no explicit markers are present.",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        user_email = options.get("user")
        default_missing = options.get("default_missing")

        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN -- no files will be written"))

        qs = User.objects.filter(is_active=True)
        if user_email:
            qs = qs.filter(email=user_email)

        if not qs.exists():
            raise CommandError("No matching active users found.")

        total_checked = 0
        total_updated = 0

        for user in qs:
            user_root = f"notes/{user.email}"
            updated, checked = self._process_user(user_root, dry_run, default_missing)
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
        self, user_root: str, dry_run: bool, default_missing: str | None
    ) -> tuple[int, int]:
        checked = 0
        updated = 0

        for storage_path in _walk(user_root):
            checked += 1
            rel_to_root = str(PurePosixPath(storage_path).relative_to(user_root))

            try:
                with default_storage.open(storage_path) as note_file:
                    content = note_file.read().decode("utf-8")
            except Exception as exc:
                self.stderr.write(f"  skip (read error) {storage_path}: {exc}")
                continue

            frontmatter, body = _parse(content)
            detected = _classify_source_mix(body)
            if detected is None:
                detected = default_missing

            if detected is None or frontmatter.get("source_mix") == detected:
                continue

            frontmatter["source_mix"] = detected
            updated += 1
            new_content = _render(frontmatter, body)

            if dry_run:
                self.stdout.write(f"  would update {rel_to_root} (source_mix: {detected})")
                continue

            try:
                if default_storage.exists(storage_path):
                    default_storage.delete(storage_path)
                default_storage.save(storage_path, ContentFile(new_content.encode("utf-8")))
                self.stdout.write(f"  updated {rel_to_root} (source_mix: {detected})")
            except Exception as exc:
                self.stderr.write(f"  failed to write {storage_path}: {exc}")

        return updated, checked

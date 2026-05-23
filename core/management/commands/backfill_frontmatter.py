"""
core/management/commands/backfill_frontmatter.py

Walk every .md file in every active user's notes vault and ensure it has
valid YAML frontmatter. Files with no frontmatter get one generated.
Files with frontmatter that is missing fields get those fields merged in
without overwriting existing values.

Usage:
    python manage.py backfill_frontmatter
    python manage.py backfill_frontmatter --dry-run
    python manage.py backfill_frontmatter --user me@example.com
"""

import re
from datetime import date
from pathlib import PurePosixPath

import yaml
from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand

from core.models import JobContext

User = get_user_model()

FRONTMATTER_RE = re.compile(r"^---\n(.*?)\n---\n?", re.DOTALL)

# Files to skip -- not vault notes
SKIP_NAMES = {"skills"}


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


def _infer_type(parts: tuple) -> str:
    """
    Infer the note type from its path components (relative to the user notes root).
    e.g. ('job a', 'daily_logs', '2026-04-16.md') -> 'daily_log'
    """
    name_stem = PurePosixPath(parts[-1]).stem if parts else ""
    parts_lower = [p.lower() for p in parts]

    if "daily_logs" in parts_lower:
        return "daily_log"
    if "people" in parts_lower:
        return "people_page"
    if name_stem == "meetings":
        return "meetings_log"
    if name_stem == "progress":
        return "performance"
    # index.md directly inside a project subfolder (depth >= 3: context/project/index.md)
    if name_stem == "index" and len(parts) >= 3:
        return "project_index"
    return "note"


def _parse(content: str) -> tuple[dict, str]:
    """Return (frontmatter_dict, body_text). frontmatter_dict is {} if absent or unparseable."""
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


class Command(BaseCommand):
    help = "Inject missing YAML frontmatter into notes vault .md files."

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

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        user_email = options.get("user")

        if dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN -- no files will be written"))

        qs = User.objects.filter(is_active=True)
        if user_email:
            qs = qs.filter(email=user_email)

        # Build notes_folder -> context_slug map once (shared across users)
        context_map = dict(
            JobContext.objects.exclude(notes_folder="").values_list("notes_folder", "slug")
        )

        total_checked = 0
        total_updated = 0

        for user in qs:
            user_root = f"notes/{user.email}"
            updated, checked = self._process_user(user, user_root, context_map, dry_run)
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
        self, user, user_root: str, context_map: dict, dry_run: bool
    ) -> tuple[int, int]:
        today = date.today().isoformat()
        checked = 0
        updated = 0

        for storage_path in _walk(user_root):
            checked += 1
            rel_to_root = str(PurePosixPath(storage_path).relative_to(user_root))
            parts = PurePosixPath(rel_to_root).parts

            try:
                with default_storage.open(storage_path) as f:
                    content = f.read().decode("utf-8")
            except Exception as exc:
                self.stderr.write(f"  skip (read error) {storage_path}: {exc}")
                continue

            fm, body = _parse(content)
            original_fm = dict(fm)

            # Infer defaults
            context_folder = parts[0] if parts else ""
            context_slug = context_map.get(context_folder, context_folder.lower())
            note_type = _infer_type(parts)
            title = fm.get("title") or PurePosixPath(storage_path).stem.replace("-", " ").title()

            # Merge only missing fields -- never overwrite existing values
            defaults = {
                "title": title,
                "context": context_slug,
                "type": note_type,
                "created": today,
                "last_edited": today,
                "tags": [],
                "related": [],
            }
            changed = False
            for key, value in defaults.items():
                if key not in fm:
                    fm[key] = value
                    changed = True

            if not changed:
                continue

            updated += 1
            new_content = _render(fm, body)

            if dry_run:
                added_keys = [k for k in defaults if k not in original_fm]
                self.stdout.write(f"  would update {rel_to_root} (+{added_keys})")
            else:
                try:
                    if default_storage.exists(storage_path):
                        default_storage.delete(storage_path)
                    default_storage.save(storage_path, ContentFile(new_content.encode("utf-8")))
                    self.stdout.write(f"  updated {rel_to_root}")
                except Exception as exc:
                    self.stderr.write(f"  failed to write {storage_path}: {exc}")

        return updated, checked

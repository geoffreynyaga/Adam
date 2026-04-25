# Obsidian Integration

How the user's Obsidian vault connects to `media/`, Django, and Claude analysis sessions.

---

## Architecture Overview

```
Obsidian Vault (user's local vault)
        ↕ (manual sync or CLI copy)
media/notes/personal/daily/     ← daily logs
media/notes/personal/           ← other personal notes
media/notes/canonical/          ← Canonical work notes
media/notes/precision-drones/   ← Drone business notes
        ↕
Claude reads media/ directly (filesystem access)
        ↓
Claude calls Django REST API via tool calls
        ↓
Django saves structured data to PostgreSQL
```

The `media/` directory is the bridge. Claude reads raw markdown from `media/`, structures it, and writes to Django. Django doesn't read Obsidian files directly.

---

## Sync: Obsidian → media/

There is no automatic sync daemon in MVP. The workflow is:

1. User writes daily log in Obsidian as `YYYY-MM-DD.md`
2. User copies or syncs the file to `media/notes/personal/daily/YYYY-MM-DD.md`
3. User invokes Claude to analyze it (see `workflows/daily-log-analysis.md`)

Do not rename daily logs to reflect authorship state. Provenance belongs in
frontmatter and body markers, not in the filename.

**Recommended sync method: rsync**

rsync over SSH is the right solution — it's like FTP for the modern era. Only changed files are transferred. No git commits needed. No app to install on the VPS.

```bash
# One-way push: local Obsidian vault → VPS media/notes/
rsync -avz --delete \
  ~/ObsidianVault/Daily/ \
  user@your-vps:~/nyaga/server/media/notes/personal/daily/

# Push all notes by context
rsync -avz ~/ObsidianVault/Canonical/ user@your-vps:~/nyaga/server/media/notes/canonical/
rsync -avz ~/ObsidianVault/Drones/   user@your-vps:~/nyaga/server/media/notes/precision-drones/
rsync -avz ~/ObsidianVault/Personal/ user@your-vps:~/nyaga/server/media/notes/personal/
```

**Automate with a shell alias or cron job:**

```bash
# In ~/.zshrc or ~/.bashrc
alias sync-nyaga="rsync -avz ~/ObsidianVault/ user@your-vps:~/nyaga/server/media/notes/ --exclude='.obsidian/'"

# Or run automatically every 15 minutes via local cron:
# */15 * * * * rsync -az ~/ObsidianVault/ user@your-vps:~/nyaga/server/media/notes/ --exclude='.obsidian/'
```

**Then run Claude analysis on the VPS:**
```bash
ssh user@your-vps
cd ~/nyaga
# Claude Code or a management command analyses the synced files and calls the Django API
python manage.py analyze_daily_log 2026-03-31
```

This is the complete loop: **write locally in Obsidian → rsync to VPS → Claude analyses on VPS → saves to production DB**.

**Other sync options (less preferred):**
- **Local dev only:** Symlink `media/notes/personal/daily/` to the Obsidian daily folder
- **iCloud / Obsidian Sync + rsync:** If vault is on iCloud, wait for sync then rsync to VPS
- **CLI tool:** A `python manage.py sync_obsidian` management command can wrap the rsync in Phase 3

The Phase 3 feature (bi-directional Obsidian sync) will automate this with a proper watcher daemon. For MVP, rsync + alias is sufficient.

---

## media/ Directory Layout

```
media/
├── skills/              ← Claude skill prompts (read by agent, updated by system_evolution)
│   ├── adhd_coach.md
│   ├── messaging.md
│   ├── canonical_docs.md
│   ├── precision_drones_ceo.md
│   ├── relationships.md
│   ├── voice.md
│   ├── system_evolution.md
│   ├── input_processor.md
│   └── api_contract.md
├── profiles/
│   └── user.md          ← Behavioural profile (rewritten monthly by system_evolution)
├── summaries/
│   ├── daily/           ← YYYY-MM-DD.md (kept 90 days then archived)
│   ├── weekly/          ← YYYY-WNN.md
│   └── monthly/         ← YYYY-MM.md
├── notes/
│   ├── canonical/       ← Canonical work notes
│   ├── precision-drones/ ← Drone business notes
│   ├── personal/
│   │   ├── daily/       ← Daily logs (primary Obsidian import point)
│   │   └── ...
│   ├── people/          ← Per-person notes
│   └── learning/        ← Codebase learning, concepts
├── drafts/              ← Message drafts (manual cleanup)
├── exports/             ← Generated reports (90-day retention)
├── voice/               ← Voice recordings (deleted 30 days post-transcription)
└── archive/             ← Long-term storage
```

---

## Naming Conventions

| Type | Pattern | Example |
|------|---------|---------|
| Daily log | `YYYY-MM-DD.md` | `2026-03-31.md` |
| Weekly summary | `YYYY-WNN.md` | `2026-W14.md` |
| Monthly summary | `YYYY-MM.md` | `2026-03.md` |
| Person note | `firstname-lastname.md` | `leo-kiprotich.md` |
| Skill file | `skill-name.md` or `skill-name_v2.md` | `messaging_v2.md` |
| Export | `YYYY-MM-DD-type.md` | `2026-03-31-weekly-report.md` |

For authorship provenance, use `source_mix` in frontmatter and body markers
defined in `workflows/note-provenance.md`.

---

## File ↔ Database Relationship

The filesystem and PostgreSQL are complementary, not redundant:

| Data | Primary source | Synced to |
|------|----------------|-----------|
| Notes content | `media/notes/` (markdown) | PostgreSQL TEXT + pgvector embeddings |
| Daily summaries | `media/summaries/daily/` (markdown) | PostgreSQL `DailySummary` model |
| Skill files | `media/skills/` (markdown) | PostgreSQL `SkillFileVersion` model |
| User profile | `media/profiles/user.md` (markdown) | PostgreSQL `UserProfile` model |
| Tasks | PostgreSQL `Task` model | Not in filesystem |
| Interactions | PostgreSQL `Interaction` model | Not in filesystem |
| Metrics | PostgreSQL `PerformanceSnapshot` model | Not in filesystem |

**Rule:** If it's structured and queryable, it lives in PostgreSQL. If it's long-form markdown, it lives in `media/` with a corresponding DB row for metadata and embeddings.

---

## Django's Relationship to media/

Django's `MEDIA_ROOT` points to `server/media/`. This means:

- Django views and Celery workers can read/write files via standard Python file I/O
- Agents (running as Django management commands or Celery tasks) access the same filesystem
- `media/` is **not** served publicly — it's internal only
- The `core` app provides file path helpers so paths are consistent across the codebase

---

## Phase 3: Bi-Directional Sync

The eventual full integration (not MVP):

- Obsidian vault on iCloud/Obsidian Sync → rsync to `media/notes/`
- Notes created in Nyaga web app → synced back to Obsidian vault
- Apple Notes integration via iOS Shortcuts
- Auto-tagging of imported notes, semantic clustering, linked notes sidebar

For now: manual file copy + daily-log-analysis workflow is the complete loop.

# Spec: Markdown Filesystem (media/)

The `media/` directory is the shared filesystem between Django and AI agents. Its structure is the taxonomy. Folder paths encode meaning — an agent navigating the directory can find relevant content without a database query.

---

## Directory Tree

```
media/
├── skills/                         # AI skill prompts — the system's "personality"
│   ├── messaging.md
│   ├── tasks.md
│   ├── meetings.md
│   ├── relationships.md
│   ├── voice.md
│   ├── canonical_docs.md
│   ├── precision_drones_ceo.md
│   ├── adhd_coach.md
│   ├── system_evolution.md
│   ├── input_processor.md
│   └── api_contract.md            # Behavioural guidance for agent → Django actions
│
├── profiles/
│   └── user.md                     # Behavioural profile (rewritten monthly, ~500 lines max)
│
├── summaries/
│   ├── daily/                      # Auto-generated daily summaries
│   │   └── 2026-03-28.md
│   ├── weekly/                     # Auto-generated weekly reports
│   │   └── 2026-w13.md
│   └── monthly/                    # Auto-generated monthly analyses
│       └── 2026-03.md
│
├── notes/                          # User notes, organised by domain
│   ├── canonical/                  # Notes tagged canonical
│   │   ├── multipass-pr-review.md
│   │   └── jira-epic-progress.md
│   ├── precision-drones/           # Notes tagged precision_drones
│   │   ├── kcaa-filing.md
│   │   └── hhla-partnership.md
│   ├── personal/                   # Notes tagged personal
│   │   └── family-followups.md
│   ├── people/                     # Notes about specific people
│   │   ├── leo.md
│   │   └── sally.md
│   └── learning/                   # Codebase learning guides
│       ├── qemu-basics.md
│       └── multipass-architecture.md
│
├── drafts/                         # In-progress content (autosaved from web editor)
│   └── draft-mattermost-update.md
│
├── exports/                        # Generated reports for Google Docs
│   ├── weekly-report-2026-w13.md
│   └── monthly-report-2026-03.md
│
├── voice/                          # Temp voice recordings (auto-delete after 30 days)
│   └── capture-2026-03-28-1430.webm
│
└── archive/                        # Old versions of skills, profiles, summaries
    ├── skills/
    │   └── messaging_v1.md
    └── profiles/
        └── user-2026-02.md
```

---

## Naming Conventions

- **Dates in filenames:** ISO format. `2026-03-28.md`, `2026-w13.md`, `2026-03.md`.
- **Slugified names:** lowercase, hyphens, no spaces. `multipass-pr-review.md`, not `Multipass PR Review.md`.
- **Version suffixes for skills:** `messaging.md` (current), `messaging_v1.md` (archived).
- **People notes:** first name or full name slug. `leo.md`, `sally-chen.md`.
- **Do not encode provenance in filenames:** authorship state belongs in note metadata, not path names.

---

## How Agents Navigate This

An agent doesn't need an index file or database query to find content. The folder structure is self-describing:

- Need the user's communication style? → `media/profiles/user.md`
- Need to draft a Canonical-related message? → load `media/skills/messaging.md` + `media/skills/canonical_docs.md` + scan `media/notes/canonical/` for recent context
- Need to prepare a manager briefing? → `media/skills/relationships.md` + `media/notes/people/[manager-name].md`
- Need last week's summary? → `media/summaries/weekly/2026-w12.md`

The router in the `intelligence` app knows the folder structure. When it classifies an intent, it knows which folders to scan. The skill files themselves can reference folder paths ("For canonical context, also read the 3 most recent files in media/notes/canonical/").

---

## File ↔ Database Relationship

Some content exists in both places:
- **Notes** have a `Note` model row (with metadata, tags, pgvector embedding) AND a markdown file in `media/notes/`. The database is for search and metadata. The file is for agent access and human readability.
- **Summaries** have an `AIInteraction` log row AND a markdown file in `media/summaries/`. The database tracks that the summary was generated. The file is the actual content.
- **Skills** have a `SkillFileVersion` row AND a markdown file in `media/skills/`. The database tracks versioning. The file is the actual prompt.

The database is the source of truth for structured data. The filesystem is the source of truth for markdown content. They complement each other.

---

## Cleanup Rules

| Directory | Retention | Cleanup |
|-----------|-----------|---------|
| `media/voice/` | 30 days post-transcription | Daily cron |
| `media/drafts/` | Manual (you delete when done) | None |
| `media/exports/` | 90 days | Weekly cron |
| `media/archive/` | Indefinite | Manual |
| `media/summaries/daily/` | 90 days (then archived) | Monthly cron |
| Everything else | Indefinite | None |

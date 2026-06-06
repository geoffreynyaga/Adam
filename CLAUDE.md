# ADAM

**Tagline:** "Outthink the Overwhelm."

A single-user AI productivity companion built for a software engineer at Canonical and CEO of Precision Drones Kenya — both with severe ADHD. The AI externalises executive function so the user can focus on doing, not remembering.

## Some rules

- Its not a must you do something, you can say, all good, nothing to do here, it makes sense.
- Its ok to tell me "no" and refuse and to refuse to do something stupid. I give you permission. you are like my parent and i'm your child. If I want to resiously override, i will use a word like "override"

- I'm an idiot, do not be very quick to say "yes" and o=imlenent things. i want to learn, so push back hard on ideas and do not be shy to show me things.

- I prefer readable code more than magic fancy code.

- Never use em-dashes, emojis and niceties.

- I love anime, aliens, movies and sci-fi, not sure why that matters to you, but I thought you should know.

- Never write migrations files for Django. Always run the manage.py command to generate them, and show me the command before you run it.

- Never add Co-Authored-By or any Claude/AI attribution lines to git commits.

- save any plans or discussion markdowns files in the plans/ dir

- run `npx fallow` whenever we make changes to `NATIVE/` and `ui/`. do not take the fallow results super strictly or correct, its justa a sanity checlk. you need to decide whether to implement its suggestiosn or not based on your judgement.

## Job Contexts (non-negotiable taxonomy)

| Context | Role | Key artifacts |
|---------|------|---------------|
| `canonical` | Software Engineer (Documentation) | PRs, GitHub issues, JIRA epics, Multipass/ |
| `precision_drones` | CEO | KCAA memos, partnership docs (HHLA Sky, Good Drone Co), tender responses |
| `personal` | Life | Family, health, personal errands |

Every task, note, interaction, and metric is tagged to one of these three. This powers all analytics and the dual-job balance tracking.

## Core Loop

**Capture → Clarify → Act → Reflect → Improve**

The agent reads raw input (voice, text, Obsidian log), structures it via tool calls, saves to Django, and learns from diffs between AI drafts and user actions.

## Stack Decisions (no need to revisit)

- **Django 5.x + DRF** — backend, ORM, REST API, admin
- **PostgreSQL 16 + pgvector** — self-hosted, no Supabase
- **Celery + Redis** — background jobs and queues
- **Direct LLM APIs** (Claude Sonnet, GPT-4o Mini, Gemini Flash) — no OpenClaw/LangChain
- **Tool use / structured output** — all LLM → DB writes go through JSON schema + DRF validation
- **media/ filesystem** — shared state between Django and AI agents (skills, notes, summaries, profiles)
- **Expo (React Native)** — mobile; **React + webpack** — web

## File Index

### architecture/
| File | Contents |
|------|----------|
| `stack.md` | Full tech stack with rationale; React web notes absorbed here |
| `project-structure.md` | Monorepo layout (`server/`, `ui/`, `native/`, `media/`) |
| `django-apps.md` | All Django apps and their responsibilities |
| `media-filesystem.md` | `media/` directory structure, naming conventions, agent navigation |

### agents/
| File | Contents |
|------|----------|
| `agent-to-django.md` | **Start here for agent integration.** Tool use pattern, DRF validation, retry logic, auth |
| `tool-calls.md` | All 16 tool JSON schemas ready for `intelligence/tools.py` |
| `skill-files.md` | Actual content of every `media/skills/*.md` file |
| `context-evolution.md` | Context management, tiered memory, self-improvement loop, cost reality (~$23/month) |

### product/ui/
| File | Contents |
|------|----------|
| `design-language.md` | **Minimal Notion-like design spec** — colors, typography, layout principles |
| `screens.md` | All screen specs adapted for minimal design |
| `mobile.md` | Expo/React Native mobile app spec |

### product/features/
| File | Contents |
|------|----------|
| `capture.md` | Capture engine: text, voice, links, < 3 second task creation |
| `ai-input-capture.md` | **Full pipeline for the CaptureInput text box** — handle resolution, Claude tool calls, preview/confirm flow, skill file, self-improvement loop |
| `tasks.md` | Task system, villain framing, priority, boss mechanic |
| `focus-timer.md` | Focus sessions, distraction logging, session reports |
| `relationships.md` | Sally's Rule, mind map, per-person tracking, effort logging |
| `daily-briefings.md` | Morning war room, evening debrief, daily command center |
| `notifications.md` | All notification types, timing, tone rules |
| `metrics-gamification.md` | Performance dashboard, EF debt, gamification, streaks |

### integrations/
| File | Contents |
|------|----------|
| `github.md` | PR/issue tracking, webhooks, stale item detection |
| `speech-to-text.md` | Voice input: on-device tier + Whisper API tier |
| `background-jobs.md` | Celery tasks: async + periodic schedule |

### workflows/
| File | Contents |
|------|----------|
| `daily-log-analysis.md` | **Primary Claude workflow**: Obsidian log → tool calls → Django |
| `obsidian-integration.md` | Obsidian vault ↔ media/ ↔ Django full integration |
| `note-provenance.md` | Stable filenames + source markers + `source_mix` convention |

### reference/
| File | Contents |
|------|----------|
| `metrics-formulas.md` | All 45 metric formulas across 9 categories with targets |
| `design-decisions.md` | Why each major architectural decision was made |

### operations/
| File | Contents |
|------|----------|
| `deployment.md` | VPS setup, systemd services, Caddy, backup strategy |
| `vps-sync.md` | **Local Claude analysis against prod data + notes S3 sync.** fetch_context.py flow, S3 file structure, index_notes command, auth pattern |

## "If you need X, read Y" Lookup

| Task | File(s) |
|------|---------|
| Implement a new Claude tool call | `agents/tool-calls.md` + `agents/agent-to-django.md` |
| Write a new skill file | `agents/skill-files.md` (see existing patterns) |
| Understand the daily log analysis flow | `workflows/daily-log-analysis.md` |
| Set up a new Django app | `architecture/django-apps.md` + `architecture/project-structure.md` |
| Style a new UI component | `product/ui/design-language.md` |
| Add a new screen | `product/ui/screens.md` (patterns) + `product/ui/design-language.md` |
| Add a Celery task | `integrations/background-jobs.md` |
| Deploy or update the VPS | `operations/deployment.md` |
| Run Claude analysis against prod data | `operations/vps-sync.md` |
| Sync notes to S3 / rebuild note index | `operations/vps-sync.md` |
| Understand cost implications | `agents/context-evolution.md` |
| Add a new metric | `reference/metrics-formulas.md` |

## Agent Loading Patterns

**For interactive analysis sessions (Claude Desktop/Code):**
1. Load `agents/tool-calls.md` — know the tools
2. Load `agents/skill-files.md` — relevant skill(s) for the task
3. Load `media/profiles/user.md` — behavioural context
4. RAG: retrieve relevant notes/summaries from `media/`

**For daily log processing:**
1. Follow `workflows/daily-log-analysis.md` exactly
2. Load skills: `adhd_coach.md` + `system_evolution.md`
3. Read last 3 days of `media/summaries/daily/` for pattern detection

**For Django backend development:**
1. Read `architecture/django-apps.md` + `architecture/project-structure.md`
2. Read `agents/agent-to-django.md` for any AI integration work
3. Read `reference/design-decisions.md` for why things are the way they are

**For UI development:**
1. Read `product/ui/design-language.md` first — all colors, spacing, typography
2. Read `product/ui/screens.md` for the specific screen
3. Check `product/ui/mobile.md` if working on Expo

## Key Invariants

1. **No shame language** — never "you missed" or "you failed" anywhere in UI copy
2. **draft_message never auto-sends** — always returns text for user review
3. **Confidence < 0.7** → call `flag_for_review` before any primary tool
4. **Max 1 retry** on failed tool call validation, then stop and flag
5. **media/ is the agent filesystem** — skills, profiles, summaries, notes live here as markdown
6. **Task titles always start with a verb** — imperative, action-first format. Examples: "Review auth middleware PR", "Submit Q2 budget forecast", "Call Sarah re: partnership proposal". Never noun-first ("Q2 budget forecast submission") or gerund-first ("Reviewing the PR"). Apply to all tool call output that produces task `title` fields.

## Claude Code Rules (enforced in all sessions)

- **Always use `pnpm`** for the UI — never `npm` or `yarn`.
- **Never run `makemigrations` or `migrate`** without explicit user approval. After model changes, state what migration command is needed and wait for the user to say yes.
- **Never run destructive shell commands** (`DROP`, `rm -rf`, `flush`, `reset --hard`, etc.) without explicit user approval.
- **Never push to git remote** without explicit user instruction.
- **Never auto-commit** — only commit when the user explicitly asks.
- **After editing files in `ui/`**:
  - **Lint**: run `pnpm exec eslint <file1> <file2>` on only the touched files. Resolve errors before committing. Warnings are advisory. Scripts: `pnpm run lint` (errors block, CI gate), `pnpm run lint:fix` (auto-fix changed file), `pnpm run lint:strict` (errors + warnings, strict gate).
  - **Format**: run `pnpm exec prettier --write <file1> <file2>` on only the touched files after edits. Prettier config: `ui/.prettierrc.json` (singleQuote, printWidth 100, trailingComma all). Script: `pnpm run format` for whole project (ask before using).
  - Do NOT run `lint:fix` or `format` blanket across the whole codebase without asking first — it creates noisy unrelated diffs.

## Dummy / Placeholder Data Rules

- **Never use real identifying names** in dummy data, fixtures, or example content. This includes: employer names (Canonical, Precision Drones Kenya), partner org names (HHLA Sky, Good Drone Co.), regulatory body names (KCAA), product names (Multipass), and real people's names (Geoff Nyaga).
- Use generic substitutes: people = invented first + last names, orgs = fictional company names (Acme Tech, Skyline Ops, BridgeCo, Summit Partners), job contexts = "Job A" / "Job B" / "Personal" in labels.
- Apply this rule to: `data/dummy.ts`, test fixtures, Storybook stories, screenshots, and any documentation examples.

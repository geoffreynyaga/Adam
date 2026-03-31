# Spec: React Web Application (ui/)

---

## Architecture

The React app lives in `ui/` and is bundled by webpack. It is a single-page application. Django serves it through one template — a minimal HTML shell that loads the webpack bundle. All data comes from the Django REST API.

There is no separate Node.js server. Webpack is a build tool only. In development, webpack-dev-server runs alongside Django with a proxy to the API. In production, webpack builds once, output goes to `server/static/ui/`, and WhiteNoise serves it.

---

## Webpack Setup

- Entry point: `ui/src/index.js`
- Output: `server/static/ui/` (the Django static directory)
- Dev server: port 3000, proxies `/api/*` to Django at port 8000
- Production build: minified bundle + source maps, output to `server/static/ui/`
- Loaders: Babel (JSX + modern JS), CSS/PostCSS, asset loader for fonts and images
- No SSR. No Next.js. This is a simple SPA bundled into Django's static assets.

---

## Key Pages

| Page | Route | Purpose |
|------|-------|---------|
| War Room | `/` | Morning briefing, top 3 priorities, stale items, people to ping |
| Tasks | `/tasks` | Task list with filters (job context, status, priority, tags) |
| Focus | `/focus` | Focus timer, villain selection, distraction logger |
| People | `/people` | Relationship mind map, contact list, interaction history |
| Chat | `/chat` | Full-screen AI chat (also accessible via FAB from every page) |
| Notes | `/notes` | Notion-like markdown editor, search, tag browse |
| Metrics | `/metrics` | Performance dashboard, gamification, EF debt score |
| Settings | `/settings` | Profile, notification prefs, home/work location, integrations |

---

## Shared With Expo?

No. The React web app and the Expo native app do NOT share components. They hit the same API. Their UX is fundamentally different — web has full-width layouts, keyboard navigation, a markdown editor; mobile has bottom tabs, swipe gestures, a FAB, voice input. Trying to share code between them will create an abstraction that satisfies neither platform. Build them independently.

If obvious duplication emerges later (API client logic, type definitions), extract a tiny `packages/shared/` package. But not until you feel the pain.

---

## Design Language on Web

The exact same dopamine-dark theme from agents.md applies. Off-black background, job-coded accent colors, large cards with extreme padding, max 720px content width. Comic Neue toggle for draft/dump mode. Inter for focus/read mode.

On the design inspiration images vs plain black-and-white: **use the dopamine-dark theme with color accents.** Plain black-and-white will not provide the visual reward feedback that makes the app addictive. The color accents (cyber lime on completion, crimson on boss villain, orange on stale items) are functional, not decorative — they provide instant visual feedback that your ADHD brain needs. The dark background reduces eye strain. This is the right call.

---

## Note Editor

The web note editor is the Notion-like experience. Use a rich markdown editor library (Tiptap, Milkdown, or similar). Features:
- Markdown editing with live preview
- Auto-save every 5 seconds of inactivity (debounced PATCH)
- Auto-tagging: AI analyses content on save and suggests tags
- Linked notes: sidebar shows related notes (by tag overlap or semantic similarity via pgvector)
- Saves content to both the database (Note model) and to `media/notes/` as a markdown file

# Webpack Clean Plan — UI Bundle Size Reduction

**Scope:** `ui/` only. Run `pnpm`, never `npm`/`yarn`.
**Working directory:** `/Users/geoff/Documents/code/ADAM/ui`
**Branch:** create new branch per step, or commit incrementally on `main` per existing pattern.
**Verify after each step:** `pnpm run build && pnpm test`.
**Capture metrics after each step:** record `du -sh static/ui/main*.js` before vs after.

## Baseline (recorded 2026-05-02)

- `main.js` minified: **1.7M**
- `main.css`: 108K
- Webpack stats unminified total: 3.7M
- Top 5 unminified culprits: date-fns 1,599KB · framer-motion+motion-dom 665KB · react-dom 545KB · react-router 480KB · @xyflow/react+system 412KB
- Lottie 343KB used in 1 file. tailwind-merge 103KB for one util.

---

## Step 1 — Fix `date-fns` locale leak

**Status:** Done in `b821d7a`.
**Measured:** before `1.7M`; after `1.7M`. Build passed. Tests passed `43/43`. Remaining date-fns weight comes from date-fns function imports and the current `react-big-calendar` path, not the locale barrel.

**Why:** `import { enUS } from 'date-fns/locale'` resolves to the locale barrel index, which re-exports every locale (Russian, Belarusian, Kazakh, Tamil, Ukrainian, Slovenian, etc.). Webpack cannot tree-shake the barrel; ~50 locales × ~8KB `formatDistance.js` each plus surrounding files = several hundred KB.

**Subpath imports prove out at `node_modules/.../date-fns/locale/en-US/`.**

**Files to edit:** any file importing from `date-fns/locale`.

```
grep -rn "from 'date-fns/locale'" src/
```

**Change pattern:**

```ts
// before
import { enUS } from 'date-fns/locale';

// after
import { enUS } from 'date-fns/locale/en-US';
```

**Risk:** none. Runtime API identical.

**Expected drop:** 500KB-1MB unminified. Likely 200-400KB minified.

**Verify:**
```
pnpm run build
du -sh static/ui/main*.js
npx webpack --mode production --json 2>/dev/null | python3 -c "import json,sys; d=json.load(sys.stdin); df=[m for m in d.get('modules',[]) if 'date-fns' in m.get('name','')]; print(f'date-fns modules: {len(df)} totaling {sum(m.get(\"size\",0) for m in df):,} bytes')"
```
Module count should drop from 826 to <30.

**Commit:** `perf(ui): import en-US locale via subpath to drop date-fns barrel`

---

## Step 2 — Remove Lottie

**Status:** Done in `6d8b472`.
**Measured:** before `1.7M`; after `1.4M`. Webpack main.js changed from `1.71 MiB` to `1.38 MiB`. Lottie grep after build: `0`. Build passed. Tests passed `43/43`.

**Why:** `@lottiefiles/react-lottie-player` = 343KB unminified for one usage in `MoodCheckInCard`. User decision: REMOVE.

**Replacement:** simple inline SVG with CSS animation. Mood check-in is a brief celebratory moment; an animated SVG is sufficient.

**Files involved:**
- `src/components/mood/MoodCheckInCard.tsx` — drop `Player` import, replace render block
- `src/index.jsx` or wherever — remove `LOTTIE_URL` reference if exposed
- `static/ui/lottie/feeling.json` — delete asset (large JSON)
- `package.json` — `pnpm remove @lottiefiles/react-lottie-player`

**Implementation:**

1. Read `src/components/mood/MoodCheckInCard.tsx`. Note the existing Player props: `src={LOTTIE_URL}`, `autoplay`, `keepLastFrame`, `onEvent` triggering `handlePlayerReady` on `'load'`.

2. The Player wraps a celebratory animation. Replace with a static inline SVG with a CSS pulse/scale animation. Suggested: an animated heart, smiley, or radiating dot. Keep the same dimensions and surrounding container classes so the card layout is unchanged.

3. `playerRef` and `handlePlayerReady` exist for autoplay timing; new SVG plays via CSS so just call any "ready" effect immediately on mount via `useEffect(() => { handleReady(); }, [])`.

4. Remove `LOTTIE_URL`, `resolveStaticAssetUrl` import (if no other consumer — `grep -rn 'resolveStaticAssetUrl' src/`), and `Player` import.

**Replacement SVG snippet** (drop in instead of `<Player ... />`):

```tsx
<svg
  width="120"
  height="120"
  viewBox="0 0 100 100"
  className="mood-pulse"
  aria-hidden="true"
>
  <circle cx="50" cy="50" r="20" fill="#EA580C" className="mood-pulse-core" />
  <circle cx="50" cy="50" r="20" fill="none" stroke="#EA580C" strokeWidth="2" className="mood-pulse-ring" />
</svg>
```

Add to `src/input.css` or a colocated style:

```css
@keyframes mood-pulse-core {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}
@keyframes mood-pulse-ring {
  0% { transform: scale(1); opacity: 0.6; }
  100% { transform: scale(2.2); opacity: 0; }
}
.mood-pulse-core { transform-origin: 50% 50%; animation: mood-pulse-core 1.6s ease-in-out infinite; }
.mood-pulse-ring { transform-origin: 50% 50%; animation: mood-pulse-ring 1.6s ease-out infinite; }
```

5. Delete `static/ui/lottie/feeling.json` if it exists. `find . -path '*/static/ui/lottie/*' -delete` after confirming the path. Also check `media/` for any Django copies.

6. `pnpm remove @lottiefiles/react-lottie-player`

**Risk:** low. Visual change only; the celebratory beat is preserved. Verify the mood card renders by visiting Focus → Timer Active → completion.

**Expected drop:** 343KB unminified, ~120KB minified.

**Verify:** build clean, no Lottie strings in bundle:
```
pnpm run build
grep -c "lottie\|Lottie" static/ui/main*.js
```
Expect 0.

**Commit:** `perf(ui): replace Lottie player with CSS-animated SVG in MoodCheckInCard`

---

## Step 3 — Code-split Calendar + People pages

**Status:** Done in `5ebd93c`.
**Measured:** before `1.4M`; after `744K`. Webpack entrypoint main changed from `1.48 MiB` to `820 KiB`. Build passed and emitted route/vendor chunks. Tests passed `43/43`.

**Why:** Calendar page (react-big-calendar + lodash + popper + react-overlays = 540KB) and People page (xyflow = 412KB) are heavy and only loaded when their routes are visited. Lazy-loading removes ~950KB from the initial bundle.

**File:** `src/routes/index.tsx`.

**Pattern:**

```tsx
import { lazy, Suspense } from 'react';

const Calendar = lazy(() => import('@/pages/Calendar').then(m => ({ default: m.Calendar })));
const People = lazy(() => import('@/pages/People').then(m => ({ default: m.People })));
// (add others later if desired: Singularity, Reports, Finance — they all have heavy children)

function RouteFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-stone-400 text-sm">
      Loading...
    </div>
  );
}
```

Wrap the `<Routes>` (or each lazy route element) with `<Suspense fallback={<RouteFallback />}>`. Simplest: wrap the whole `<Routes>` body once.

**Other candidates** (apply same pattern; each saves a chunk from initial bundle):
- `Singularity` (xyflow-likely or heavy graph)
- `GitHub` (markdown-heavy)
- `Notes` (markdown editor)
- `Finance` (FinanceCaptureInput chain)
- `Reports`

Recommendation: lazy-load **all top-level page routes** for consistency. The default route (`<WarRoom />`) stays eager since it's the landing.

**Code change to routes/index.tsx — replace the import block and wrap Routes:**

```tsx
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
// keep eager: WarRoom (landing) — small or heavily linked
import { WarRoom } from '@/pages/WarRoom';

// lazy chunks
const Calendar = lazy(() => import('@/pages/Calendar').then(m => ({ default: m.Calendar })));
const Finance = lazy(() => import('@/pages/Finance').then(m => ({ default: m.Finance })));
const Focus = lazy(() => import('@/pages/Focus').then(m => ({ default: m.Focus })));
const GitHub = lazy(() => import('@/pages/GitHub').then(m => ({ default: m.GitHub })));
const Metrics = lazy(() => import('@/pages/Metrics').then(m => ({ default: m.Metrics })));
const Notes = lazy(() => import('@/pages/Notes').then(m => ({ default: m.Notes })));
const People = lazy(() => import('@/pages/People').then(m => ({ default: m.People })));
const Reports = lazy(() => import('@/pages/Reports').then(m => ({ default: m.Reports })));
const SessionComplete = lazy(() => import('@/pages/Focus/SessionComplete').then(m => ({ default: m.SessionComplete })));
const Settings = lazy(() => import('@/pages/Settings').then(m => ({ default: m.Settings })));
const Singularity = lazy(() => import('@/pages/Singularity').then(m => ({ default: m.Singularity })));
const Suggestions = lazy(() => import('@/pages/Suggestions').then(m => ({ default: m.Suggestions })));
const Tasks = lazy(() => import('@/pages/Tasks').then(m => ({ default: m.Tasks })));
const TimerActive = lazy(() => import('@/pages/Focus/TimerActive').then(m => ({ default: m.TimerActive })));
const VillainSelection = lazy(() => import('@/pages/Focus/VillainSelection').then(m => ({ default: m.VillainSelection })));
```

Wrap the protected layout body in `<Suspense>`:

```tsx
<Route ... element={<RequireAuth><AppLayout /></RequireAuth>}>
  <Route index element={<WarRoom />} />
  <Route path="tasks/" element={<Suspense fallback={<RouteFallback />}><Tasks /></Suspense>} />
  ...
</Route>
```

Or wrap the whole `<Routes>` once for simpler code:

```tsx
function RoutesApp() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>...</Routes>
    </Suspense>
  );
}
```

Single wrap is fine and preferred.

**Risk:** low. Each route gets its own webpack chunk. First navigation to a page triggers a small fetch. Add prefetch later if perceived latency is an issue.

**Expected drop in `main.js`:** 950KB+ unminified. Chunks land in `static/ui/<hash>.js` files. Total disk usage similar; initial paint is what matters.

**Verify:**
```
pnpm run build
ls -lh static/ui/*.js | head -20
```
Expect main.js shrunk significantly + several new chunk files.

**Commit:** `perf(ui): code-split top-level pages with React.lazy`

---

## Step 4 — Drop tailwind-merge

**Status:** Done in `79c2331`.
**Measured:** before `744K`; after `720K`. Webpack main.js changed from `744 KiB` to `717 KiB`. Build passed. Tests passed `43/43`. Generated JS grep for `tailwind-merge`/`twMerge`: `0`.

**Why:** 103KB for one utility (`cn`) that is mostly defensive. `tailwind-merge` only matters when conflicting Tailwind classes from multiple sources collide. Most callsites use `cn` as a habit. Tailwind class conflicts in this codebase are rare and resolvable by source-order class wins.

**Decision:** drop `tailwind-merge` entirely. Keep `clsx` (already used). Rename or alias `cn` to `clsx`.

**Files:**
- `src/lib/utils.ts` — replace `cn` with `clsx`
- `package.json` — `pnpm remove tailwind-merge`

**Implementation:**

```ts
// src/lib/utils.ts
import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}
```

That's it. All existing `cn(...)` callsites continue to work, the only difference being that conflicting tailwind utility classes are no longer deduplicated — last class string wins (CSS source order).

**Audit risk surface:**
```
grep -rn "cn(" src/ | wc -l
```
Spot-check 5-10 callsites where `cn(...)` combines a base style with an override — those are the places where a real conflict could appear. If the override class comes after the base, it wins via CSS source order anyway.

**Risk:** low-medium. If a callsite passes overrides BEFORE base classes, the override silently loses. Manual scan of `cn(` usages flags this.

**Mitigation if regressions appear:** swap the offending callsite from `cn(override, base)` to `cn(base, override)` — natural fix.

**Expected drop:** 103KB unminified, ~30-40KB minified.

**Verify:** build clean, all UI renders. Visit each major page (Tasks, Calendar, Focus, People, Finance, WarRoom).

**Commit:** `perf(ui): drop tailwind-merge in favor of clsx`

---

## Step 5 — Replace `react-markdown` stack with `marked`

**Status:** Done in `19c1ae2`.
**Measured:** before `720K`; after `628K`. Webpack main.js changed from `717 KiB` to `627 KiB`. Build passed. Tests passed `43/43`. Generated JS grep for `react-markdown`/`remark-gfm`/`micromark`/`mdast-util`: `0`.

**Why:** `react-markdown` + `unified` + `micromark` + `mdast-util-*` + `remark-gfm` totals ~250KB unminified. `marked` is ~50KB unminified, ~30KB minified. We render trusted internal content (briefings, notes, GitHub PR bodies are user/owner-controlled or already sanitized server-side).

**Files using markdown:**
- `src/components/tasks/EditTaskPanel.tsx`
- `src/components/intelligence/BriefingContent.tsx`
- `src/pages/GitHub/index.tsx`
- `src/pages/Notes/NoteEditor.tsx`

**Install:** `pnpm add marked dompurify && pnpm add -D @types/dompurify`. DOMPurify required because `marked` returns raw HTML and we shouldn't trust GitHub PR bodies blindly. (~20KB for DOMPurify minified.)

**Build a thin wrapper** at `src/components/ui/Markdown.tsx`:

```tsx
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { useMemo } from 'react';

interface MarkdownProps {
  children: string;
  className?: string;
}

marked.setOptions({ gfm: true, breaks: true });

export function Markdown({ children, className }: MarkdownProps) {
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(children, { async: false }) as string), [children]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
```

**Replace each usage:**

```tsx
// before
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
<ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>

// after
import { Markdown } from '@/components/ui/Markdown';
<Markdown>{content}</Markdown>
```

**Risk:** medium. Some `react-markdown` features (custom component renderers via the `components={{...}}` prop) need different handling. Search for callsites passing `components={...}` and either:
(a) drop the customization (often it's just `a` tag styling — handle via CSS on the wrapper div), or
(b) post-process the HTML in the wrapper.

**Audit:**
```
grep -rn "ReactMarkdown" src/ | grep -B1 -A5 "components="
```

**Cleanup after migration:**
```
pnpm remove react-markdown remark-gfm
```
The `unified`/`micromark`/`mdast-util-*` deps are transitive — they drop automatically with `react-markdown`.

**Expected drop:** ~200KB unminified.

**Verify:** every markdown surface renders correctly. Specific checks:
- Code blocks
- Tables (GFM)
- Links open correctly (the `Markdown` wrapper produces plain `<a>` tags — confirm target/rel needed; if so add hook)
- GitHub PR markdown (often has weird inline HTML; DOMPurify strips dangerous bits)

**Commit:** `perf(ui): replace react-markdown stack with marked + DOMPurify`

---

## Step 6 — Replace `@xyflow/react` mind map with `d3-force` + custom SVG

**Status:** Done.
**Measured:** before `628K`; after `628K` for initial `main.js` because People is already lazy-loaded. Total emitted JS dropped from about `1.29 MiB` to `1.14 MiB`; the old `xyflow` vendor chunk was removed and the new `d3-force` vendor chunk is `14.9 KiB`. Build passed. Tests passed `46/46`. Generated JS grep for `@xyflow`/`ReactFlow`/`xyflow`: `0`.

**Why:** 412KB total (`@xyflow/react` + `@xyflow/system`) for one component (`RelationshipGraph`). `d3-force` alone is ~25KB minified; pair with a few hundred lines of SVG rendering for an Obsidian-style mind map.

**Files involved:**
- `src/components/people/RelationshipGraph.tsx` — full rewrite
- `package.json` — `pnpm remove @xyflow/react` and `pnpm add d3-force`. Optionally `d3-zoom` (~10KB) for pan/zoom; or implement manually.

**Approach (Obsidian-style):**

1. Read existing `RelationshipGraph.tsx` to understand the data shape: what `Contact[]` and `RelationshipStrength` look like, what edges exist, and what each node renders.

2. Build nodes as plain SVG `<circle>` + `<text>` (or `<foreignObject>` if HTML labels are required). Edges as `<line>` or `<path>`.

3. Use `d3-force` to compute positions:

```ts
import { forceSimulation, forceManyBody, forceLink, forceCenter, forceCollide } from 'd3-force';

interface Node { id: string; label: string; x?: number; y?: number; vx?: number; vy?: number; }
interface Link { source: string | Node; target: string | Node; }

const sim = forceSimulation(nodes)
  .force('charge', forceManyBody().strength(-200))
  .force('link', forceLink(links).id((d: any) => d.id).distance(80))
  .force('center', forceCenter(width / 2, height / 2))
  .force('collide', forceCollide(28));

sim.on('tick', () => { setTickCount(t => t + 1); });  // re-render via state bump
```

4. Pan/zoom: track viewBox or transform via mouse + wheel events. Two states: `pan: {x, y}` and `zoom: number`. Apply via `<g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>`.

5. Drag nodes: on `onMouseDown`, set `node.fx = node.x; node.fy = node.y;` and `sim.alphaTarget(0.3).restart();`. On move, update fx/fy. On up, `node.fx = null; node.fy = null; sim.alphaTarget(0);`.

6. Color/strength styling: reuse the existing `strengthColor` map, just apply as SVG `stroke`/`fill`.

**Pseudocode skeleton:**

```tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { forceSimulation, forceManyBody, forceLink, forceCenter, forceCollide, type Simulation } from 'd3-force';

export function RelationshipGraph({ contacts }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [, force] = useState(0);
  const simRef = useRef<Simulation<any, any> | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  const { nodes, links } = useMemo(() => buildGraph(contacts), [contacts]);

  useEffect(() => {
    const sim = forceSimulation(nodes)
      .force('charge', forceManyBody().strength(-200))
      .force('link', forceLink(links).id((d: any) => d.id).distance(80))
      .force('center', forceCenter(400, 300))
      .force('collide', forceCollide(30))
      .on('tick', () => force(t => t + 1));
    simRef.current = sim;
    return () => { sim.stop(); };
  }, [nodes, links]);

  return (
    <svg ref={svgRef} width="100%" height="100%" onWheel={handleWheel} onMouseDown={handlePanStart}>
      <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
        {links.map((l, i) => (
          <line key={i} x1={(l.source as any).x} y1={(l.source as any).y} x2={(l.target as any).x} y2={(l.target as any).y} stroke="#d1d5db" strokeWidth={1} />
        ))}
        {nodes.map(n => (
          <g key={n.id} transform={`translate(${n.x}, ${n.y})`} onMouseDown={(e) => startDrag(e, n)} className="cursor-pointer">
            <circle r={20} fill={n.color} />
            <text textAnchor="middle" dy={4} fontSize="11" fill="white">{n.initials}</text>
            <text textAnchor="middle" dy={36} fontSize="10" fill="#374151">{n.label}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
```

**Tests:** add `src/components/people/__tests__/RelationshipGraph.test.tsx` covering at minimum: renders given a node list, renders given an edge list, click handler fires.

**Risk:** medium. Visual parity with xyflow needs polish iteration. Dragging is fiddly; budget time.

**Expected drop:** 412KB unminified.

**Verify:** People → Mind Map view renders, edges connect to right nodes, drag works, pan/zoom feels right.

**Commit:** `feat(people): replace xyflow mind map with custom SVG + d3-force`

### Step 6 Follow-up — Relationship Graph Interaction Fixes

**Status:** Implemented in working tree on 2026-05-02.

**What was fixed:**
- Connector lines now follow dragged nodes instead of staying behind on stale positions.
- Relationship connector stroke width now scales more visibly with relationship score/strength.
- Context circles are draggable.
- The central `You` node is draggable.
- Placement now seeds contacts around their own context clusters instead of scattering them on one broad ring.
- The graph now runs as a live force simulation, so dragging one node pushes neighboring nodes and the layout re-settles into clearer clusters.

**Decision on vis.js / equivalent:** not needed for this issue. The current `d3-force` + SVG implementation is already lighter than the previous `xyflow` setup and supports the requested interactions once link resolution and drag targets are fixed.

---

## Step 7 — Replace `react-big-calendar` with custom day/week view

**Status:** Implemented on 2026-05-02.

**What landed:**
- Added a custom `CalendarGrid` component for the day/week time-grid layout.
- Rewired `src/pages/Calendar/index.tsx` to use `CalendarGrid` and the custom `CalendarToolbar` instead of `react-big-calendar`.
- Removed the old `react-big-calendar` CSS overrides from `src/input.css`.
- Removed `react-big-calendar` and `@types/react-big-calendar` from the UI dependencies and refreshed `pnpm-lock.yaml`.
- Added `src/components/calendar/__tests__/CalendarGrid.test.tsx` covering event positioning, click selection, and week headers.

**Validation:**
- `pnpm run build` passes.
- `pnpm test -- --runInBand src/components/calendar/__tests__/CalendarGrid.test.tsx` passes.
- No `react-big-calendar` references remain in `ui/` source or package metadata.

**Observed outcome:** the custom calendar is in place and the dependency surface is lower, but the final webpack output still reports the same `main` entrypoint size (`625 KiB` JS / `705 KiB` total entrypoint). That suggests the old calendar package was not materially affecting the initial main entrypoint after the route-splitting work, even though it is now removed from the repo.

**Why:** 540KB total (262 lib + 150 lodash + 65 popper + 62 react-overlays + small misc) for what we use: only `day` and `week` views. The lodash/popper transitives drop entirely with rbc.

**Files involved:**
- `src/pages/Calendar/index.tsx` — replace `<BigCalendar ... />` block
- `src/components/calendar/CalendarToolbar.tsx` — already custom, mostly unchanged
- `src/input.css` — drop the rbc override section
- `package.json` — `pnpm remove react-big-calendar`

**Approach:**

Two views: `'day'` and `'week'`. Both are time-grid layouts (hours on vertical axis, columns for days). Build with CSS grid + absolute positioning.

**Component skeleton:**

```tsx
// src/components/calendar/CalendarGrid.tsx
import { addDays, format, startOfDay, differenceInMinutes } from 'date-fns';

interface CalendarEvent {
  id: string | number;
  start: Date;
  end: Date;
  title: string;
  color?: string;
}

interface Props {
  view: 'day' | 'week';
  date: Date;
  events: CalendarEvent[];
  onSelectEvent: (e: CalendarEvent) => void;
}

const HOUR_HEIGHT = 48; // px per hour
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function CalendarGrid({ view, date, events, onSelectEvent }: Props) {
  const days = view === 'day' ? [date] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i));

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="grid sticky top-0 bg-white z-10" style={{ gridTemplateColumns: `60px repeat(${days.length}, 1fr)` }}>
        <div />
        {days.map(d => <div key={d.toISOString()} className="p-2 text-xs font-semibold text-stone-700 border-b border-stone-200">{format(d, 'EEE d')}</div>)}
      </div>
      <div className="grid relative" style={{ gridTemplateColumns: `60px repeat(${days.length}, 1fr)` }}>
        <div className="flex flex-col">
          {HOURS.map(h => <div key={h} style={{ height: HOUR_HEIGHT }} className="text-[10px] text-stone-400 pr-2 text-right pt-0.5">{h}:00</div>)}
        </div>
        {days.map(d => (
          <div key={d.toISOString()} className="relative border-l border-stone-100">
            {HOURS.map(h => <div key={h} style={{ height: HOUR_HEIGHT }} className="border-b border-stone-100" />)}
            {events.filter(e => sameDay(e.start, d)).map(ev => {
              const top = (differenceInMinutes(ev.start, startOfDay(d)) / 60) * HOUR_HEIGHT;
              const height = Math.max((differenceInMinutes(ev.end, ev.start) / 60) * HOUR_HEIGHT, 20);
              return (
                <button
                  key={ev.id}
                  onClick={() => onSelectEvent(ev)}
                  className="absolute left-1 right-1 rounded text-[11px] px-1.5 py-1 text-left overflow-hidden hover:opacity-90"
                  style={{ top, height, background: ev.color ?? '#EA580C', color: 'white' }}
                >
                  <div className="font-semibold truncate">{ev.title}</div>
                  <div className="opacity-80">{format(ev.start, 'HH:mm')}</div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
```

**Overlapping events:** for v1, accept that overlapping events stack by absolute positioning at full width. v2 if needed: detect overlaps, split width by N concurrent events.

**Replace `<BigCalendar>` block in `src/pages/Calendar/index.tsx`** with `<CalendarGrid>`. Drop the `dateFnsLocalizer`, `localizer`, `Calendar as BigCalendar`, `'react-big-calendar'` imports and `'react-big-calendar/lib/css/react-big-calendar.css'`.

**Drop the rbc override CSS section in `src/input.css`** (lines containing `rbc-` or `react-big-calendar`).

**Risk:** medium. Calendar is a high-value page. Verify:
- Events render at correct times
- Day/week toggle works
- Click event opens detail panel
- Date navigation (prev/next/today) works
- Overnight events render (already had buffer logic in `rangeForView`)

**Expected drop:** 540KB unminified.

**Verify:** visit /ui/calendar/, switch views, click events, navigate dates. Compare against old behavior screenshots if available.

**Commit:** `feat(calendar): replace react-big-calendar with custom CalendarGrid`

---

## Step 8 — Framer-motion audit (optional / deferred)

**Status:** Audited on 2026-05-02. Kept deferred for code changes.

**Audit result:**
- `framer-motion` is still used across 12 UI files.
- Low-risk CSS/Tailwind replacements were identified for: `AutocompleteDropdown`, `Tasks/CaptureInput`, `FinanceCaptureInput`, `CapturePreview`, `MoodCheckInCard`, and `RecentTransactions`.
- Mixed but still replaceable usages exist in: `TaskTable`, `WarRoom`, and `Tasks/index`.
- Two usages should stay on `framer-motion` for now: `CountdownTimer` and `Singularity/index`, because they rely on layout-style digit transitions or spring-style motion that would be expensive to recreate cleanly with CSS.

**Decision:** finish this cleanup pass without touching `framer-motion` code. The best next low-risk follow-up is to replace the simple dropdown/card/error-panel animations first, while keeping the timer and Singularity motion on `framer-motion`.

**Why:** `framer-motion` + `motion-dom` = 665KB combined, used in 13 files. Most usage is simple enter/exit fade or slide animations that CSS can handle.

**Approach:** audit each usage, classify:
- **Simple** (fade, slide, scale): replace with Tailwind `transition-*` + state-driven classes or CSS keyframes
- **Complex** (drag, layout animation, gesture): keep framer-motion

**File-by-file walkthrough:** open each of the 13 files, document the motion props, decide replace vs keep.

**Effort:** 3-5 days. Defer until Steps 1-7 are landed.

**Note:** if Steps 1-7 hit the bundle target, skip this entirely.

---

## Final cleanup

**Status:** Completed on 2026-05-02, except for manual browser smoke testing.

**Results:**
- `pnpm install` equivalent refresh happened while removing the old calendar packages.
- `npx fallow health` => `Health score: 89 A`.
- `pnpm run build` passes with the existing asset-size warnings only.
- `pnpm test` passes: `5` suites, `51` tests.
- Manual smoke testing was not run in this CLI session.

After all completed steps:

1. Run `pnpm install` to refresh lockfile.
2. `npx fallow health` — confirm health score still A.
3. `pnpm run build` — final size check.
4. `pnpm test` — all tests green.
5. Manual smoke test all routes.

## Estimated total bundle drop after Steps 1-7

- Step 1 (date-fns locale): ~300KB minified
- Step 2 (Lottie): ~120KB minified
- Step 3 (lazy routes): ~400KB out of initial main.js minified
- Step 4 (tailwind-merge): ~35KB minified
- Step 5 (markdown): ~75KB minified
- Step 6 (xyflow): ~140KB minified
- Step 7 (rbc + transitives): ~190KB minified

**Initial main.js target:** **~400-500KB minified** (down from 1.7M).

Heavy work moved to lazy chunks: Calendar, People, mind map, markdown editors load on demand.

## Notes for Sonnet

- **One step per branch / commit.** Don't bundle Step 1 with Step 2.
- **Run build + test after every step.** Bundle size and test pass are the gates.
- **Record before/after sizes in the commit body** for traceability.
- **Don't add Co-Authored-By or AI attribution** — see CLAUDE.md.
- **Use pnpm.** Never npm/yarn.
- **No em-dashes, emojis, niceties** in any code, comment, or commit message.
- **Steps 6 and 7 need tests.** RTL + Jest already wired (see `src/components/capture/__tests__/`). Mind map test covers render, edge wiring, click. Calendar grid test covers event positioning math, view switching, click handler.

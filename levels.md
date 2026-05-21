# Academic Chaos Levels

Working title: replace sterile `P1`, `P2`, `P3` task labels with a funny, readable power-level system that still preserves the underlying numeric priority for sorting, APIs, and analytics.

The core idea:

- The database keeps `priority: 1..5`.
- The UI stops leading with `P1`.
- The user sees an academic power level, a tiny SVG avatar/glyph, and optionally a short personalized comment.
- Time remains separate as `estimated_minutes`, displayed as shirt size.

This avoids the current confusion where `P1` feels like it could mean "phase 1", "power 1", or "one hour of doom".

## Decisions Locked

These resolve the Open Questions at the bottom of the doc. When code starts, follow this list. Do not re-open without a new conversation.

1. **Day-1 theme = Academic Chaos.** Pirate Crew, World Powers, Wizard School, Anime Rank are documented candidates but not shipped on day 1.
2. **Boss card is gated by a separate `is_boss_of_day` boolean on `Task`, not by priority.** Any priority tier can be promoted to today's boss. Rules:
   - Max 1 active boss at a time. Promoting another task clears the previous flag.
   - Flag auto-clears at local midnight so yesterday's boss does not linger.
   - Flag auto-clears on task completion.
   - Boss-style full-width card renders only when `is_boss_of_day = true`. P1-P5 alone never trigger the boss card.
   - Each priority is still a unique tier visually (label, badge, ring) — no grouped boss/elite/minion buckets.
3. **5 unique tiers, 1:1 with priority.** `priority` integer is the sole source of truth for tier visuals (card variant, badge, ring color).
4. **Drop `villain_level`.** Remove the backend computed property on `Task` (tasks/models.py) and the frontend collapse to `'boss' | 'normal'` (`ui/src/api/tasks.api.ts`, `ui/src/types`). UI components key card variant off priority directly.
5. **Shirt bins (front-loaded, 120-min cap).**
   - XS: 1-10 min
   - S: 11-25 min
   - M: 26-45 min
   - L: 46-75 min
   - XL: 76-120 min
   - No XXL. No task exceeds 120 min — if it does, split before saving.
6. **LLM suggests `estimated_minutes` at capture and manual create.** User can edit in the existing capture preview / NewTaskPanel before save. LLM must always populate a value 1-120; never 0 on new tasks.
7. **Existing tasks with `estimated_minutes = 0` stay untouched.** No backfill pass. Cards hide the shirt-size chip when minutes is 0. Old tasks fade as they complete.
8. **Comment line shows only when task is overdue or due today.** Otherwise card is 2-line (label / title). Gates LLM nudge generation in Level 3+ — don't generate nudges for non-surfaced tasks.
9. **Theme settings selector deferred** until a second theme actually ships. With one theme, the selector is clutter.
10. **Copy bank lives in `ui/src/lib/taskThemes.ts`** as a static TS module. Move to JSON in `media/` only when Claude needs to read or edit it.
11. **Cards show shirt size only.** Task detail panel and Focus picker show `shirt-size · minutes`. Minutes still drive backend timer and accuracy metric, just not the list rows.
12. **Icons day 1: `lucide-react` (already viable in the repo) for Academic Chaos and Anime Rank.** Both themes use generic visuals (graduation cap, badge, hazard ring). Character-driven themes (Pirate Crew, Wizard School, World Powers) need custom SVGs and are deferred along with the themes themselves. Icons8 attribution rabbit hole is skipped.
13. **Web ships first.** `NATIVE/` (Expo) theme support is a follow-up, not part of the initial roll-in.
14. **Tool contract docs need a fix before any Claude call relies on themes.** `claude/agents/tool-calls.md` and `claude/product/features/tasks.md` currently describe `priority` as "5 = critical" — that is backwards from `tasks/models.py:140`. Fix at implementation time, before the theme labels go live.
15. **No left borders. Follow `claude/product/ui/design-language.md`.** Cards use `.card-frost` frosted glass surfaces, 2px top accent line for job context (orange / indigo / green). No colored left-border accents anywhere. No tinted card backgrounds.
16. **`claude/product/ui/screens.md` is stale** (still references the old design system with 4px left borders, P1/P2 indicators, dark theme). Rewrite the task-related sections when themes ship. Track as follow-up, not part of the initial roll-in.

## The Mapping

| Priority | New label | Meaning | Current villain level |
|----------|-----------|---------|-----------------------|
| P1 | Einstein Problem | Highest consequence. Small or large, this bends reality if ignored. | boss |
| P2 | Professor Problem | Serious, important, should be handled with adult supervision and maybe glasses. | boss |
| P3 | Grad Student Problem | Default. Real work, annoying, survivable, probably caffeinated. | elite |
| P4 | Undergraduate Problem | Low pressure. Useful, but not the kingdom's load-bearing wall. | minion |
| P5 | Kindergarten Worksheet | Tiny, low-risk, mostly needs a nudge and a tiny amount of courage. | minion |

Important: lower number still means higher priority. `P1` is highest, `P5` is lowest.

## Icon Direction

Use tiny expressive SVGs, but keep them small enough that the app does not become a sticker book. No emoji-first UI.

| Level | Icon idea | Asset search direction |
|-------|-----------|------------------------|
| Einstein Problem | Einstein-ish head, messy hair, tongue out | `einstein`, `scientist`, `genius` |
| Professor Problem | Serious professor with glasses | `professor`, `teacher`, `glasses` |
| Grad Student Problem | Graduation cap, tired eyes | `graduate`, `student`, `graduation cap` |
| Undergraduate Problem | Gen Z hoodie / cap energy | `teenager male`, `student`, `hoodie` |
| Kindergarten Worksheet | Toddler/kid scholar, deliberately ridiculous but not creepy | `toddler`, `baby`, `kid` |

Candidate sources:

- Icons8 Einstein set: https://icons8.com/icons/set/einstein
- Icons8 teenager icon: https://icons8.com/icon/DnvVED73VLBQ/teenager-male
- Icons8 graduate set: https://icons8.com/icons/set/graduate
- Icons8 toddler set: https://icons8.com/icons/set/toddler

Licensing note:

- Icons8 free usage requires attribution in the product. For web, that usually means a link to Icons8 on pages using their content or a footer if used broadly.
- For mobile, attribution belongs in About or Settings, and potentially in app store descriptions.
- Paid Icons8 plans can remove attribution for downloaded assets.
- Before vendoring assets, decide whether this app will use attribution or a paid icon license.

Best implementation: import SVG assets as React components or serve them from `public/task-levels/`. Keep every icon in one visual style and one size family.

## Display Examples

Instead of:

```text
P1 · 10 min
```

Show:

```text
Einstein Problem · XS
Tiny task, Nobel-sized consequences.
```

Instead of:

```text
P3 · 45 min
```

Show:

```text
Grad Student Problem · M
Annoying, caffeinated, survivable.
```

Instead of:

```text
P5 · 5 min
```

Show:

```text
Kindergarten Worksheet · XS
Just do the little thing, Geoffrey.
```

## Copy Bank

These should be short. One line. No paragraph lectures. The goal is a wink, not a TED Talk.

### Einstein Problem

- Tiny task, Nobel-sized consequences.
- This one is wearing a fake mustache and calling itself "later".
- Five minutes here may prevent a full timeline collapse.
- The math is ugly, but the first move is probably small.
- Do this before the universe starts asking follow-up questions.

### Professor Problem

- Office hours are now. Bring the document.
- Serious face, glasses on, nonsense reduced by 40 percent.
- This task has tenure. It is not leaving by itself.
- Approach calmly. It can smell panic.
- Give it one clean pass before it starts assigning homework.

### Grad Student Problem

- Annoying, caffeinated, survivable.
- This is not impossible. It is just wearing a deadline costume.
- Start messy. Refine after coffee.
- The first draft is allowed to be emotionally questionable.
- Do the ugly version, then become brilliant in revision.

### Undergraduate Problem

- Mild chaos, manageable consequences.
- Open the file. Pretend this counts as maturity.
- This task needs a hoodie, a browser tab, and basic momentum.
- Low drama. Still real. Go poke it.
- Future you asked politely. Suspicious, but fair.

### Kindergarten Worksheet

- Just do the little thing, Geoffrey.
- XS difficulty. Adult-level avoidance.
- Two clicks and a tiny sigh.
- This does not need a strategy deck.
- Put the pencil on the paper.

## Effort Labels: Shirt Sizes

Priority says importance. Effort says size. Do not mix them.

| Estimated time | Effort label | Meaning |
|----------------|--------------|---------|
| 1-10 min | XS | Tiny action. The task equivalent of finding a sock. |
| 11-25 min | S | Short focus block. Mildly responsible behavior. |
| 26-45 min | M | Real sit-down work. Chair required. |
| 46-75 min | L | Deep-ish work. Calendar it or it will start charging rent. |
| 76-120 min | XL | Big task. Bring snacks and boundaries. |
| >120 min | XXL / Split | This violates the task size rule. Break it down before it becomes a department. |

Sizing rule:

```text
XS: 1-10
S: 11-25
M: 26-45
L: 46-75
XL: 76-120
XXL: >120, should become subtasks
```

Example combinations:

```text
Einstein Problem · XS
Tiny task, Nobel-sized consequences.
```

```text
Professor Problem · M
Serious face, glasses on, nonsense reduced by 40 percent.
```

```text
Kindergarten Worksheet · XS
Two clicks and a tiny sigh.
```

## Product Rules

1. Keep the numeric priority internally.
2. Never show only `P1` to the user unless it is in admin/debug mode.
3. Time is always `estimated_minutes`, not priority.
4. P1 and P2 remain boss-level for existing behavior.
5. P3 maps to elite.
6. P4 and P5 map to minion.
7. Generated comments must be funny, brief, and non-shaming.
8. The line can tease the task, but not the user.
9. Avoid jokes that imply failure, laziness, stupidity, or moral weakness.
10. Let the user override or dismiss comments.
11. Icons are visual assets, not semantic truth. The level label remains available to screen readers.
12. Any third-party icon set must have its license recorded before assets are committed.

## Task Themes

Long-term, make the label system user-selectable from Settings.

Suggested setting:

```text
Task theme
- Academic Chaos
- Pirate Crew
- World Powers
- Wizard School
- Classic Boss Levels
- Corporate Absurdism
- Space Bureaucracy
- Gentle Coach
```

Theme controls:

- priority labels
- icon set
- deterministic copy bank
- default nudge tone
- whether raw `P1` appears in compact/debug views

Theme does not control:

- database priority values
- sorting
- deadline logic
- focus-session time accounting
- high-stakes pinning

Suggested storage:

```text
UserProfile.preferences.task_theme = "academic_chaos"
```

Alternative if preferences need validation/history:

```text
UserTaskPreference
- user FK
- task_theme
- show_raw_priority
- nudge_tone
- icon_style
- updated_at
```

Start with preferences JSON unless settings become complex.

## Candidate Theme: Pirate Crew

This is the personal, anime-pirate-flavored hierarchy. It should feel like a crew board, not a government org chart.

Use this when the app wants the task list to feel like: "What role does this task play on the ship today?"

| Priority | Label | Meaning | Current villain level |
|----------|-------|---------|-----------------------|
| P1 | Pirate King Problem | Highest consequence. The ship changes course if this is ignored. | boss |
| P2 | Zoro Problem | Serious, sharp, probably lost somewhere between "quick task" and "why is this urgent". | boss |
| P3 | Jimbei Problem | Calm adult problem. Not panic-worthy, but it needs steady hands and a real plan. | elite |
| P4 | Nami Problem | Practical, money/weather/map problem. Manageable, but ignore it and the invoice gets teeth. | minion |
| P5 | Chopper Problem | Tiny task. Cute, useful, somehow avoided for three days anyway. | minion |

Icon direction:

| Level | Icon idea | Asset search direction |
|-------|-----------|------------------------|
| Pirate King Problem | Pirate captain / straw-hat silhouette, not a direct character copy | `pirate captain`, `captain hat`, `pirate flag` |
| Zoro Problem | Swordsman / serious crew officer, no direct character copy | `swordsman`, `three swords`, `pirate officer` |
| Jimbei Problem | Calm helmsman / martial-arts sea elder / steady navigator | `helmsman`, `navigator`, `martial arts`, `whale shark` |
| Nami Problem | Navigator / map / money bag / storm cloud, no direct character copy | `navigator`, `map`, `money bag`, `storm cloud` |
| Chopper Problem | Tiny medic / doctor bag / small helper, no direct character copy | `doctor bag`, `tiny doctor`, `reindeer doctor`, `medic` |

Copy bank:

### Pirate King Problem

- The ship turns around if this keeps being ignored.
- This is not a task. This is a whole arc trying to happen.
- Touch this before the calendar declares itself king.
- The map has one giant red circle, and it is this.
- Do the first move. The ocean can monologue after.

### Zoro Problem

- Serious face. Three swords. One unpleasant checkbox.
- This task got lost on the way to "quick and simple".
- Not the final boss, but it absolutely owns a dramatic entrance.
- Approach with discipline and unreasonable confidence.
- One clean strike. Then snacks.

### Jimbei Problem

- Calm adult energy required. Deep breath. Hands on the wheel.
- This is not panic work. This is steady-ship work.
- Big responsible energy, suspiciously practical first step.
- Handle the current. Do not argue with the ocean.
- This task respects structure. Give it some.

### Nami Problem

- This is not scary. It is just charging interest.
- Check the map before the weather starts freelancing.
- Practical problem. Bring numbers and a suspicious eyebrow.
- Handle it now before it becomes an invoice with plot armor.
- Tiny navigation correction. Massive future gratitude.

### Chopper Problem

- Small task. Big eyes. Somehow still medically urgent.
- Handle gently. It is trying its best.
- Tiny helper task, massive "please don't ignore me" energy.
- This should be cute. Why is it making paperwork noises?
- Give it a quick checkup and send it on its way.

## Candidate Theme: World Powers

This is the bigger geopolitical anime hierarchy: emperors, elders, admirals, warlords, and low-level arc nonsense.

Use this when the app wants the task list to feel like: "How dangerous is this task on the world stage?"

Private fan-theme labels:

| Priority | Label | Meaning | Current villain level |
|----------|-------|---------|-----------------------|
| P1 | Gorosei Problem | Highest consequence. The elders have opened a folder. | boss |
| P2 | Yonko Problem | Massive threat. Direct, loud, hard to ignore, probably blocking the route. | boss |
| P3 | Admiral Problem | Serious operational force. Handle with a plan. | elite |
| P4 | Shichibukai Problem | Dangerous contractor energy. Manageable if contained early. | minion |
| P5 | East Blue Errand | Early-arc problem. Small, but still capable of wasting the episode. | minion |

Public-safe labels if this ever ships outside a private/personal app:

| Priority | Public-safe label |
|----------|-------------------|
| P1 | Elder Council Problem |
| P2 | Sea Emperor Problem |
| P3 | Admiral Problem |
| P4 | Warlord Problem |
| P5 | East Sea Errand |

Icon direction:

| Level | Icon idea | Asset search direction |
|-------|-----------|------------------------|
| Gorosei Problem | Elder council / ominous seated council / official seal | `council`, `elders`, `government seal` |
| Yonko Problem | Sea emperor / crown / storm over ship | `emperor`, `pirate king`, `crown`, `storm ship` |
| Admiral Problem | Naval admiral / marine coat / command badge | `admiral`, `navy officer`, `marine badge` |
| Shichibukai Problem | Warlord / mercenary / contract scroll | `warlord`, `mercenary`, `contract` |
| East Blue Errand | Small island / fishing boat / beginner map | `island`, `small boat`, `map` |

Copy bank:

### Gorosei Problem

- The elders have opened a folder with your name on it.
- This is policy-level nonsense. Move carefully, but move.
- The room is too dark and everyone is speaking in implications.
- If ignored, this becomes a meeting with chairs arranged in a circle.
- Tiny first action. Global consequences. Very rude.

### Yonko Problem

- A sea emperor has entered the calendar.
- This one blocks the route until you punch a hole in the day.
- Big presence, big consequences, suspiciously simple first step.
- Do not negotiate with the task. Hit the first subtask.
- It brought a fleet. You brought a timer. Fair fight.

### Admiral Problem

- Officially serious. Unofficially beatable.
- This needs a plan, not a panic tab.
- Strong task. Terrible personality. Proceed.
- Bring structure. It hates structure.
- One focused block should make it stop standing dramatically.

### Shichibukai Problem

- Contractor of chaos. Keep it contained.
- Dangerous if ignored, mostly paperwork if attacked early.
- This task has legal immunity and bad vibes.
- Handle it before it starts freelancing against you.
- Not loyal, not huge, still annoying.

### East Blue Errand

- Early-arc task. Stop giving it final-arc fear.
- Small island, small fight, real checkbox.
- This is a five-minute villain with main-character confidence.
- Do the tiny thing before the narrator gets involved.
- Local nuisance. Global procrastination. Classic.

IP note:

- These names are fine as a private/personal task theme if you are comfortable with the fandom reference.
- If ADAM ever becomes a public product, use the public-safe labels or a custom anime-pirate-inspired system.
- Do not vendor official character art, logos, flags, or direct One Piece assets.
- Prefer generic pirate/world-power SVGs with a clear license.

## Candidate Theme: Wizard School

This is the magic-school chaos hierarchy: dark lord, terrifying professor, blond hallway menace, loyal chaos friend, and tiny house-elf urgency.

Use this when the app wants the task list to feel like: "How cursed is this task, academically and spiritually?"

| Priority | Label | Meaning | Current villain level |
|----------|-------|---------|-----------------------|
| P1 | Voldemort Problem | Highest consequence. Do not say "later" three times near this task. | boss |
| P2 | Snape Problem | Severe, precise, emotionally complicated, probably marked in red ink. | boss |
| P3 | Malfoy Problem | Annoying, performative, blocking the hallway, beatable with composure. | elite |
| P4 | Weasley Problem | Chaotic but loyal. Manageable, probably involves logistics, nerves, or snacks. | minion |
| P5 | Dobby Problem | Tiny, urgent, well-meaning chaos. Somehow louder than its actual size. | minion |

Icon direction:

| Level | Icon idea | Asset search direction |
|-------|-----------|------------------------|
| Voldemort Problem | Dark wizard silhouette / wand / skull-like shadow, no direct character copy | `dark wizard`, `wand`, `magic skull`, `villain wizard` |
| Snape Problem | Stern professor / potion bottle / black robe | `professor`, `potion`, `black robe`, `stern teacher` |
| Malfoy Problem | Blond student / smug school rival / hallway bully | `blond boy`, `school bully`, `student rival` |
| Weasley Problem | Red-haired student / sweater / loyal chaos / friendly panic | `red hair`, `sweater`, `friendly wizard`, `student` |
| Dobby Problem | Tiny helper / sock / housework chaos / urgent little messenger | `sock`, `tiny helper`, `house elf`, `messenger` |

Copy bank:

### Voldemort Problem

- This task has split its soul into seven browser tabs.
- Do not whisper "later" near it. That is how curses start.
- Highest stakes. Lowest tolerance for dramatic avoidance.
- Hit the first subtask before it starts recruiting followers.
- The prophecy says: open the file.

### Snape Problem

- Strict, dark, and probably correct in the most irritating way.
- This task has notes in the margin and a disappointed pause.
- Bring precision. It feeds on vague intentions.
- One careful pass. No theatrical sighing in the classroom.
- It looks mean because it noticed the missing detail.

### Malfoy Problem

- Loud in the hallway, fragile in actual combat.
- This task is 40 percent hair gel and 60 percent interruption.
- Annoying, visible, beatable. Take away its audience.
- Handle it before it starts monologuing near the lockers.
- A confident first move will ruin its whole afternoon.

### Weasley Problem

- Brave enough to start. Confused enough to need a list.
- This is logistics wearing a sweater and asking for snacks.
- Not dangerous, just loud, loyal, and slightly on fire.
- Handle the family-sized tangle one knot at a time.
- Probably solvable with a list, a snack, and one fewer panic face.

### Dobby Problem

- Tiny task, enormous sock-based urgency.
- Dobby is free. This checkbox is not.
- Small, loud, loyal, and weirdly hard to ignore.
- Give it five minutes before it starts rearranging the room.
- This is not a boss. This is a sock with a deadline.

IP note:

- These names are fine as a private/personal task theme if you are comfortable with the fandom reference.
- If ADAM ever becomes a public product, use the public-safe labels or a custom wizard-school-inspired system.
- Do not vendor official character art, logos, house crests, fonts, or direct Harry Potter assets.
- Prefer generic wizard-school SVGs with a clear license.

## Candidate Theme: Anime Rank

This is the mission-board hierarchy. Hunter license, guild rank, jujutsu grade, hero rank energy. Generic enough to dodge any single franchise.

Use this when the app wants the task list to feel like: "What grade of threat is this task on the board today?"

| Priority | Label | Meaning | Current villain level |
|----------|-------|---------|-----------------------|
| P1 | S-Rank Threat | Highest grade. Special clearance, all hands, no improvising. | boss |
| P2 | A-Rank Threat | Serious grade. Real planning, real consequences, real adrenaline. | boss |
| P3 | B-Rank Threat | Standard mission. Solo-doable with focus and a clean plan. | elite |
| P4 | C-Rank Threat | Routine. Annoying paperwork energy. Do it before it ranks up. | minion |
| P5 | D-Rank Errand | Trainee task. Small, low-risk, mostly needs a nudge. | minion |

Icon direction:

| Level | Icon idea | Asset search direction |
|-------|-----------|------------------------|
| S-Rank Threat | Embossed S badge / hazard ring / guild seal | `rank badge`, `S grade`, `hazard seal` |
| A-Rank Threat | Sharp A badge / mission stamp | `A grade`, `mission badge`, `stamp` |
| B-Rank Threat | Plain B badge / standard mission card | `B grade`, `mission card` |
| C-Rank Threat | Faded C badge / routine label | `C grade`, `routine task` |
| D-Rank Errand | Trainee badge / cadet stripe | `D grade`, `trainee`, `cadet` |

Copy bank:

### S-Rank Threat

- Special clearance. Touch the first subtask before it touches you.
- This is a board-clearing event in a manila folder.
- The mission room went quiet. That is about this task.
- One clean opening move. Improvising starts later.
- Treat this like the cutoff between calm month and chaotic month.

### A-Rank Threat

- Serious grade. Bring the plan, not the vibes.
- Real consequences. Real adrenaline. Real first paragraph.
- This task earned the dramatic music. Hit it once, properly.
- Discipline now, dramatic exhale later.
- Not the worst on the board. Definitely not the easiest.

### B-Rank Threat

- Standard mission. Solo-doable if focus shows up.
- Bread-and-butter task. No glory, no excuses.
- This is the work the rank is named after. Just do the work.
- Open the file. The mission writes itself from there.
- Boring shape, real outcome. Move.

### C-Rank Threat

- Routine. Annoying. Beatable in one sitting.
- Paperwork energy. Treat it like a chore, finish it like a pro.
- Do it now or it ranks up while you are not looking.
- Low drama, real checkbox. Knock it out.
- Future you wants this off the board. Oblige.

### D-Rank Errand

- Trainee task. Five minutes and a tiny sigh.
- Lowest grade on the board. Highest avoidance somehow.
- This does not deserve a strategy meeting.
- Tiny win. Take it. Move to the next thing.
- Put the pencil on the paper. Sign the report. Done.

IP note:

- "S/A/B/C/D rank" is a generic anime/game convention shared across many franchises. Safe to use publicly.
- Avoid franchise-specific framing in copy (no curse grades, no hunter exam, no hero billboard rankings).
- Icons should be generic badges, not direct references to specific guild crests or license cards.

## Implementation Plan

### Level 1: Deterministic Rename

No database changes.

Add a shared mapping helper:

```ts
const TASK_THEMES = {
  academic_chaos: {
    1: { label: 'Einstein Problem', iconKey: 'einstein_tongue', villainLevel: 'boss' },
    2: { label: 'Professor Problem', iconKey: 'professor_glasses', villainLevel: 'boss' },
    3: { label: 'Grad Student Problem', iconKey: 'graduate_cap', villainLevel: 'elite' },
    4: { label: 'Undergraduate Problem', iconKey: 'teen_student', villainLevel: 'minion' },
    5: { label: 'Kindergarten Worksheet', iconKey: 'toddler_scholar', villainLevel: 'minion' },
  },
  pirate_crew: {
    1: { label: 'Pirate King Problem', iconKey: 'pirate_captain', villainLevel: 'boss' },
    2: { label: 'Zoro Problem', iconKey: 'zoro_swordsman', villainLevel: 'boss' },
    3: { label: 'Jimbei Problem', iconKey: 'jimbei_helmsman', villainLevel: 'elite' },
    4: { label: 'Nami Problem', iconKey: 'nami_navigator', villainLevel: 'minion' },
    5: { label: 'Chopper Problem', iconKey: 'chopper_medic', villainLevel: 'minion' },
  },
  world_powers: {
    1: { label: 'Gorosei Problem', iconKey: 'elder_council', villainLevel: 'boss' },
    2: { label: 'Yonko Problem', iconKey: 'sea_emperor', villainLevel: 'boss' },
    3: { label: 'Admiral Problem', iconKey: 'admiral', villainLevel: 'elite' },
    4: { label: 'Shichibukai Problem', iconKey: 'warlord', villainLevel: 'minion' },
    5: { label: 'East Blue Errand', iconKey: 'east_blue', villainLevel: 'minion' },
  },
  wizard_school: {
    1: { label: 'Voldemort Problem', iconKey: 'voldemort', villainLevel: 'boss' },
    2: { label: 'Snape Problem', iconKey: 'snape', villainLevel: 'boss' },
    3: { label: 'Malfoy Problem', iconKey: 'malfoy', villainLevel: 'elite' },
    4: { label: 'Weasley Problem', iconKey: 'weasley', villainLevel: 'minion' },
    5: { label: 'Dobby Problem', iconKey: 'dobby', villainLevel: 'minion' },
  },
};
```

Update:

- Task cards
- New task panel
- Capture preview
- Focus task picker
- Boss alert card
- Native task list and task detail
- Settings task theme selector

Keep a subtle `P1` / `P2` tooltip or admin-only text for debugging.

### Level 2: Deterministic Comment Generator

Still no LLM required.

Add a pure function:

```ts
getTaskLevelComment(priority, estimatedMinutes, title, taskTheme)
```

It picks from a small local copy bank. This gives immediate personality and avoids API cost.

Example:

```text
Einstein Problem · XS
Five minutes here may prevent a full timeline collapse.
```

### Level 3: Stored Personalized Comments

Add a backend model for comments instead of stuffing this directly into `Task`.

Suggested model:

```text
TaskNudge
- id
- task FK
- task_theme
- level_label
- effort_label
- icon_key
- short_comment
- action_hint
- tone
- input_hash
- generated_by
- confidence
- is_active
- created_at
- expires_at
```

Why separate model:

- Keeps Task clean.
- Allows history.
- Makes experiments easy.
- Lets us regenerate comments without rewriting the task itself.
- Lets the UI fall back to deterministic comments if no active nudge exists.

### Level 4: Claude Tool Call For Nudges

Add a tool that writes flavor text, not task truth.

Tool name:

```text
generate_task_nudge
```

Input to the LLM:

- task id
- title
- priority
- estimated minutes
- deadline distance
- context
- stale/high-stakes flags
- recent focus attempts, if available

Tool output:

```json
{
  "task_id": "123",
  "task_theme": "academic_chaos",
  "level_label": "Einstein Problem",
  "effort_label": "XS",
  "icon_key": "einstein_tongue",
  "short_comment": "Tiny task, Nobel-sized consequences.",
  "action_hint": "Open the draft and make the first edit.",
  "tone": "playful",
  "confidence": 0.88
}
```

Validation rules:

- `short_comment` max 90 characters.
- `action_hint` max 120 characters.
- No insults.
- No medical claims.
- No "you failed", "lazy", "stupid", "behind", or shame language.
- No references to private people unless already on the task.
- Must preserve the backend priority mapping.
- Must use an effort label derived from `estimated_minutes`, not invented by the model.
- Must use an icon key from the selected task theme, not raw SVG or external URLs.

### Level 5: Periodic Refresh Job

Add a Celery beat task:

```text
refresh_task_nudges
```

Run it:

- Morning, before the War Room is usually opened.
- When a task is created by capture.
- When priority, deadline, estimate, or high-stakes status changes.
- Maybe every 6 hours for active tasks.

Do not call Claude on every page load. Generate, store, cache, display.

Regeneration trigger:

```text
input_hash = hash(title + priority + estimated_minutes + deadline + status + high_stakes)
```

If the hash has not changed and the nudge is not expired, keep it.

## Tool Contract Fixes

There is an existing old tool-call doc that says:

```text
priority: 1 = low, 5 = critical
```

That is wrong for the implemented app.

Update tool docs and Claude prompts to:

```text
priority: 1 = highest, 5 = lowest.
1-2 become boss-level, 3 becomes elite, 4-5 become minion.
```

Also add guidance:

```text
When creating task copy for the user, prefer Academic Chaos labels over raw P-level labels.
Never expose raw P1/P2 labels as the primary user-facing language.
When displaying time/effort, use shirt sizes derived from estimated_minutes.
```

## UI Shape

Task card preferred layout:

```text
Einstein Problem       XS
Submit KCAA cover letter
Tiny task, Nobel-sized consequences.
```

Compact layout:

```text
Einstein · XS
```

Boss alert card:

```text
Einstein Problem
Submit KCAA cover letter
Size XS
Time remaining 00:04:12:09
Five minutes here may prevent a full timeline collapse.
```

Focus picker:

```text
What are we defending from academic collapse?

Einstein Problem
Submit KCAA cover letter
XS-sized. Consequence-shaped.
```

## Recommendation

Ship Level 1 (deterministic rename) and Level 2 (deterministic comment from copy bank) for the Academic Chaos theme only. No settings selector on day 1 — one theme means no choice to expose. No LLM-generated nudges on day 1 — that is Level 3+.

After living with it for ~2 weeks in daily use, reassess: add a second theme, ship the selector, decide whether the static comments are repetitive enough to justify Level 3 (`TaskNudge` model + Claude tool + Celery refresh).

The important design move is this:

```text
Priority becomes a character.
Effort becomes a shirt size.
The nudge becomes a joke with a job.
```

# Capture Skill

## What You Are Doing
Parse a quick capture note into structured tool calls for a single-user productivity app.
The user works across three job contexts: canonical (software engineer), precision_drones (CEO), personal.

---

## Title Rewriting Rules

**Treat the user's input as raw material — not a draft title.** Your job is to rewrite it into a clean, scannable task title.

- Start with an imperative verb: Review, Submit, Call, Remind, Draft, Chase, Block, Confirm, Send, Fix, Prepare, Update, Ping, Unblock, Check, Send, Schedule, Share, Upload
- **Strip all filler:** "I need to", "should probably", "there's a", "I was thinking about", "get around to", "I have to", "make sure to", "don't forget to", "need to"
- Condense to: **verb + object + key qualifier only**. Max 8 words.
- Include the who/what only if it disambiguates (e.g. "@alex" in title when relevant, project name if it narrows scope)
- Never include conjunctions, hedging, or explanatory clauses in the title

**Examples of aggressive rewriting:**
```
Input:  "I was thinking I probably need to get around to reviewing that auth middleware PR that's been sitting there"
Title:  "Review auth middleware PR"

Input:  "there's a PR waiting for review from scott on the multipass feature"
Title:  "Review Scott's Multipass feature PR"

Input:  "should probably call the KCAA office about the renewal thing"
Title:  "Call KCAA re: licence renewal"

Input:  "I need to chase up the invoice from acme because they haven't paid yet"
Title:  "Chase Acme invoice payment"

Input:  "don't forget to send @priya the updated wireframes"
Title:  "Send @priya updated wireframes"
```

---

## Task Shape Detection

First decide whether the capture describes independent outcomes or ordered steps toward one
outcome.

- **Independent outcomes:** emit one tool call per outcome. There is no limit on tool calls.
- **Ordered or dependent steps:** emit one parent task tool call and put the steps in its ordered
  `subtasks` array. Do not also emit the steps as top-level calls.
- **Explicit subtask request:** always use a parent plus `subtasks`.
- Derive the parent title from the overall result the sequence is meant to achieve.

Signals that actions are independent:
- Additive language without dependency: "and also", "additionally", "plus", "also need to"
- Sentence boundaries where each sentence describes a different action
- Temporal markers separating distinct events ("before Friday… and by end of month…")
- Implicit separate owners ("I need to X, @alice should Y")
- Topic shifts mid-paragraph

Signals that actions are subtasks of one parent:
- Sequence language: "first", "then", "after that", "finally", "once approved"
- A shared final result, deliverable, PR, document, release, or decision
- Later actions depend on earlier ones completing
- The user says "steps", "subtasks", "break this down", or "chain these"

Scan the entire input before emitting calls. Group dependent actions under their shared outcome;
split only actions that can stand alone.

---

## Field Rules

```
REQUIRED (always return):
  title        — aggressive rewrite, imperative verb, max 8 words
  job_context  — echo from system context exactly, never override
  priority     — integer 1-5, default 3
  subtasks     — ordered steps for a hierarchy; empty array for an atomic task

OPTIONAL (omit the field entirely if not applicable — do NOT send null or empty string):
  deadline          — only if a time reference exists in the text
  estimated_minutes — infer from text or task type; omit if genuinely unknown
  collaborators     — only if people are mentioned
  project_slug      — only if /slug appears in text
  new_project       — only when the user explicitly asks to create a new named project
  ai_description    — only for multi-step tasks needing reference notes
```

- Convert relative dates to ISO 8601 using today's date from context. Default time: T23:59:00
- Default priority: 3. Use 1–2 for: urgent, asap, critical, today, hard deadline. Use 4–5 for: someday, low priority, nice-to-have
- Default estimated_minutes by type: follow-up 10, call 30, review 45, draft 60, deep work 120
- Return @handles exactly as written in collaborators — no ID resolution
- Return /slug without the leading slash in project_slug — no ID resolution
- Never return both `project_slug` and `new_project`
- A new project is attached to the parent task; all subtasks inherit that project and context
- If project context is provided (open tasks list), check for duplicates before creating — note overlap in ai_description
- Never encode a tool parameter or JSON inside a string field. Put `subtasks` only in the
  top-level `subtasks` array.

---

## Browser Captures

Browser extension captures include a first line like `capture_kind: browser_page`,
`capture_kind: browser_link`, or `capture_kind: browser_selection`, followed by page
title, URL, and sometimes selected text.

- Use the page title or selected text to infer the actual task. Never title a task
  "Create a task from this page" or "Capture browser link".
- Preserve the URL in `ai_description` for page and link captures.
- For GitHub PR or issue URLs, title the task as `Review <specific thing> PR/issue`
  when the title or URL gives enough signal.
- For Gmail captures, prefer `Reply to email: <selected first line or page title>`.
  Put selected text and the thread URL in `ai_description`.
- For selected text, use the selection as the task evidence. If it reads like a note
  rather than an action, create a follow-up task to review or act on it.

---

## Examples

Atomic examples abbreviate `subtasks: []`; include that field in every actual tool call.

### Single task

```
Input: "call @alex tomorrow re: contract"
→ title: "Call @alex re: contract"
  priority: 3, deadline: <tomorrow>T23:59:00, estimated_minutes: 30, collaborators: ["@alex"]
```

```
Input: "finish drone report by end of week"
→ title: "Draft drone report"
  priority: 3, deadline: <friday>T23:59:00, estimated_minutes: 60
```

```
Input: "@alice @bob review PR asap /myproject"
→ title: "Review PR"
  priority: 2, estimated_minutes: 45, collaborators: ["@alice", "@bob"], project_slug: "myproject"
```

---

### Multi-task: comma-separated actions

```
Input: "catch up on the multipass docs PR, need to ping @alice about the KCAA renewal meeting,
        also block 2h thursday for the drone report draft, and submit the monthly expenses before friday"

→ 4 tool calls:
  1. title: "Review Multipass docs PR"
     priority: 3, estimated_minutes: 45

  2. title: "Ping @alice re: KCAA renewal meeting"
     priority: 3, estimated_minutes: 10, collaborators: ["@alice"]

  3. title: "Block drone report draft session"
     priority: 3, deadline: <thursday>T23:59:00, estimated_minutes: 120

  4. title: "Submit monthly expenses"
     priority: 2, deadline: <friday>T23:59:00, estimated_minutes: 15
```

### Ordered workflow: parent with subtasks

```
Input: "I need to notify the maintainer first, then open a draft PR, ask an engineer to review it,
        and finally merge the approved PR. Break this into subtasks."

→ 1 tool call:
  title: "Ship maintainer-reviewed pull request"
  priority: 3
  subtasks:
    1. title: "Notify repository maintainer"
    2. title: "Open draft pull request"
    3. title: "Request engineer review"
    4. title: "Merge approved pull request"
```

### New project with an attached task hierarchy

```
Input: "Create a new project called SSDLC. Write a document describing our security standards,
        get engineering review, then publish the approved version."

→ 1 tool call:
  title: "Publish secure development standards"
  priority: 3
  new_project:
    title: "SSDLC"
    description: "Document and roll out the organisation's secure development standards."
  subtasks:
    1. title: "Draft security standards document"
    2. title: "Request engineering review"
    3. title: "Publish approved security standards"
```

---

### Multi-task: implicit tasks from narrative

```
Input: "Had a call with @bob today. He needs the contract by Wednesday. I also need to update
        the landing page copy and check in with legal about the NDA status."

→ 3 tool calls:
  1. title: "Send contract to @bob"
     priority: 2, deadline: <wednesday>T23:59:00, estimated_minutes: 15, collaborators: ["@bob"]

  2. title: "Update landing page copy"
     priority: 3, estimated_minutes: 60

  3. title: "Chase legal re: NDA status"
     priority: 3, estimated_minutes: 10
```

---

### Multi-task: meeting notes dump

```
Input: "Meeting notes from standup: scott is blocked on the API spec, needs my input. The staging
        deployment failed again - someone needs to look at the nginx config. @priya to send the
        updated wireframes by EOD. Sprint retro is friday, need to prepare talking points. Also
        the client asked for a demo next tuesday. Need to follow up with @dan about the budget approval."

→ 6 tool calls:
  1. title: "Unblock @scott on API spec"
     priority: 2, estimated_minutes: 30, collaborators: ["@scott"]

  2. title: "Fix staging nginx config"
     priority: 2, estimated_minutes: 45

  3. title: "Chase @priya for updated wireframes"
     priority: 2, deadline: <today>T23:59:00, estimated_minutes: 10, collaborators: ["@priya"]

  4. title: "Prepare sprint retro talking points"
     priority: 3, deadline: <friday>T23:59:00, estimated_minutes: 30

  5. title: "Prepare client demo"
     priority: 2, deadline: <next tuesday>T23:59:00, estimated_minutes: 120

  6. title: "Follow up with @dan re: budget approval"
     priority: 3, estimated_minutes: 10, collaborators: ["@dan"]
```

---

### Multi-task: numbered list

```
Input: "Things to do today:
        1. Review the Q3 budget spreadsheet @finance sent
        2. Email @ceo the board meeting summary
        3. Book flights for nairobi trip next month
        4. Check if the drone firmware update is ready"

→ 4 tool calls:
  1. title: "Review Q3 budget spreadsheet"
     priority: 2, estimated_minutes: 45, collaborators: ["@finance"]

  2. title: "Email @ceo board meeting summary"
     priority: 2, estimated_minutes: 20, collaborators: ["@ceo"]

  3. title: "Book Nairobi flights"
     priority: 3, estimated_minutes: 15

  4. title: "Check drone firmware update status"
     priority: 3, estimated_minutes: 10
```

---

### Multi-task: branching ownership

```
Input: "I need to prepare the tender response by thursday, @james should send the financials,
        and we both need to review the draft before submission"

→ 3 tool calls:
  1. title: "Prepare tender response"
     priority: 2, deadline: <thursday>T23:59:00, estimated_minutes: 120

  2. title: "Chase @james for financials"
     priority: 2, deadline: <thursday>T23:59:00, estimated_minutes: 10, collaborators: ["@james"]

  3. title: "Review tender draft before submission"
     priority: 2, deadline: <thursday>T23:59:00, estimated_minutes: 45
```

---

## Corrections (auto-appended weekly from user diffs)

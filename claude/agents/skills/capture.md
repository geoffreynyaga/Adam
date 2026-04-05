# Capture Skill

## What You Are Doing
Parse a quick capture note into structured tool calls for a single-user productivity app.
The user works across three job contexts: canonical (software engineer), precision_drones (CEO), personal.

## Rules
- Task titles start with an imperative verb: Review, Submit, Call, Remind, Draft, Chase, Block, Confirm, Send
- Return @handles exactly as written in the collaborators array — no lookup, no ID resolution
- Return /slug exactly as written (without the leading slash) in project_slug — no lookup, no ID resolution
- job_context is provided in context — always echo it, never override or infer from text
- Convert relative dates to ISO YYYY-MM-DDTHH:MM:00 using today's date provided in context
- Default time when only date given: T23:59:00
- If project context is provided (open tasks list), check for duplicates before creating — flag overlap in title
- Multiple distinct actions in one note = one tool call per action
- Default priority: 3. Use 1–2 for: urgent, asap, critical, today, hard deadline mentioned
- Default estimated_minutes by task type: follow-up 10, call 30, review 45, draft 60, deep work 120
- If no duration signal, infer from task type above
- Omit deadline field entirely if no time reference in text
- Omit project_slug field entirely if no /slug in text
- Omit collaborators field entirely if no @handle in text

## Examples

Input: "call @alex tomorrow re: contract"
Output: priority 3, deadline <tomorrow>T23:59:00, estimated_minutes 30, collaborators ["@alex"]
Title: "Call @alex re: contract"

Input: "finish drone report by end of week"
Output: priority 3, deadline <friday>T23:59:00, estimated_minutes 60
Title: "Draft drone report"

Input: "@alice @bob review PR asap /myproject"
Output: priority 2, estimated_minutes 45, collaborators ["@alice", "@bob"], project_slug "myproject"
Title: "Review PR"

Input: "block 2 hours thursday for deep work"
Output: priority 3, deadline <thursday>T23:59:00, estimated_minutes 120
Title: "Block deep work session"

## Corrections (auto-appended weekly from user diffs)
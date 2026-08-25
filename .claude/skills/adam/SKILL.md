---
name: adam
description: Post text, plans, or recommendations to the ADAM backend as tasks via the `adam` CLI. Use when the user says "post to adam", "send to adam", "capture this in adam", "add these as tasks", or asks to push a plan/recommendations/todo list to their ADAM task backend.
---

# Post to ADAM

Send text to the ADAM capture pipeline using the `adam` shell CLI. The server
runs Claude Sonnet on the raw text, splits it into one or more tasks, and saves
them. You send raw text; you do NOT structure it into a task yourself.

## The command

Always use `--yes`. You are an agent with no terminal, so the interactive
confirm prompt does not apply to you. `--yes` auto-confirms every parsed task.

For a single short line:

```
adam post --yes "fix the auth token expiry bug"
```

For multi-line text, a plan, or a list of recommendations, pipe it on stdin so
quoting and newlines stay intact:

```
adam post --yes <<'EOF'
Plan:
1. write the auth module
2. add tests for login
3. deploy to staging
EOF
```

One blob can become many tasks. Do not loop and call `adam post` per line. Send
the whole plan once; the server splits it.

## "Post the above"

When the user says "post the above" or "send those recommendations", gather the
relevant text from this conversation (the recommendations, the plan, the list),
and pipe that as one blob. Strip your own commentary and headers; send the
actionable content. Each distinct action becomes a task.

## Job context

Three contexts exist: `canonical`, `precision_drones`, `personal`. By default
omit the flag and let the server infer per task. Add a flag only when the user
says which context, or it is unambiguous:

- `--canonical` work / engineering
- `--precision` precision drones / CEO
- `--personal` life, health, errands

## After posting

The CLI prints `saved [<id>] <title>` per task and a count. Report those back to
the user plainly: how many saved, their titles. Tell the user `adam undo`
reverts the last post if anything is wrong.

## Failure modes

- `adam: not logged in. run: adam login` — the user must run `adam login` in
  their own terminal once (it prompts for a password interactively; you cannot
  do it). Tell them, then stop.
- `adam: input is N chars, over the ... cap` — the blob is too big and the
  server would drop tasks. Split it into two posts, or prefix the command with
  `ADAM_MAX_CHARS=12000` only if the user approves.

## Do not

- Do not structure the text into a task JSON yourself. Send raw text.
- Do not post secrets, credentials, or API keys.
- Do not invent tasks the user did not ask to capture.

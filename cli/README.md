# adam CLI

Post text to the ADAM capture pipeline from any terminal or any Claude Code
agent (via the Bash tool). One agent generates a plan, another posts it to the
backend as tasks.

The server does the structuring. The CLI sends raw text; Claude Sonnet runs
server-side, splits the blob into one or more tasks, resolves `@handles` and
`/slugs`, and returns them. No client-side LLM.

Design notes: `../plans/adam-cli-capture.md`.

## Install

Needs `curl` and `jq`. Symlink onto your PATH:

```
ln -s "$(pwd)/cli/adam" ~/.local/bin/adam
```

## Use

```
adam login                     # prompt email + password, store token in keychain
adam logout                    # delete the stored token

adam post "fix the auth token expiry bug"
adam post --canonical "review the PR from Dana"
adam post --yes -f plan.md     # agent mode: auto-confirm every parsed task
cat plan.md | adam post --yes  # stdin also works

adam list                      # print boss of the day and today's tasks
adam undo                      # delete the tasks saved by the last post
```

`adam list` calls `GET /api/tasks/` (active, visible, urgency-ordered). It
prints the `is_boss_of_day` task under BOSS OF THE DAY and the rest under TODAY,
each as `[context] - due_date  title`. Overdue tasks (deadline before today) are
marked with a `!` and shown in red when the output is a terminal. No extra deps:
color is ANSI, suppressed when piped or redirected. On a terminal each row is
truncated to the window width (one line per task, `...` when cut); piped output
is never truncated so the full text survives downstream.

Context flags: `--canonical`, `--precision` (precision_drones), `--personal`.
Omit them to let the server infer the context, falling back to your default.

## Confirm behavior

- Interactive (default): prints each parsed task with a `[Y/n]` prompt. Enter
  (or `y`) saves, `n` rejects. Default is save, so a stream of Enters commits.
- `--yes`: auto-confirms every parsed task. For agents with no human at the
  keyboard. A bad parse saves silently, so `adam undo` reverts the last post.

## Auth

DRF token auth. `adam login` calls `POST /api/accounts/login/`, stores the
returned token in the macOS keychain (service `adam-api-token`, account
`adam`). The token never touches shell history. Re-run `adam login` only if it
stops working.

## Input size

The server caps Claude output at 4096 tokens, so an oversized blob silently
yields fewer tasks than it should. The CLI guards the input at 8000 chars and
fails loud. Raise it for a genuinely large plan:

```
ADAM_MAX_CHARS=12000 adam post --yes -f big-plan.md
```

## Target

Prod only: `https://adam.geoffreynyaga.com` (hardcoded in the script).

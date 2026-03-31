# Spec: Agent ↔ Django Integration

This is the most important spec. It defines how AI agents read context, produce results, and persist them back to your Django database — and how you guarantee the output is usable.

---

## The Core Question

"How do I save LLM output to DB if I can't trust the format?"

**You don't trust the format. You enforce it.** There are three layers of defence, and together they make this reliable without OpenClaw or any framework.

---

## Layer 1: Tool Use / Structured Output (The Real Answer)

Claude, GPT-4o, and Gemini all support **tool use** (also called "function calling"). This is the single most important thing to understand:

When you define a tool with a JSON schema, the LLM is **structurally constrained** to return valid JSON matching that schema. It cannot return free-form text when a tool call is requested. The API itself enforces the structure.

**This means you do NOT need to:**
- Parse free-form text and hope it's JSON
- Prompt the LLM to "please return valid JSON"
- Use regex to extract JSON from a text response

**What you do instead:**

Define your actions as tools in the Claude/GPT API call. Example: you define a tool called `create_task` with parameters `title` (string, required), `priority` (integer 1-5, required), `tags` (array of strings), `deadline` (ISO date string, optional). The LLM calls the tool. The API returns a structured `tool_use` block with those exact fields and types. Your Python code receives a validated dict. You pass it to a DRF serialiser. Done.

This is not "hoping the LLM follows instructions." This is a structural guarantee from the API. The JSON is always valid. The fields always match the schema. The types are always correct. Claude's tool_use and GPT's function_calling have been battle-tested for this exact use case.

---

## Layer 2: DRF Serialiser Validation (Safety Net)

Even with tool use guaranteeing valid JSON, the LLM might produce a semantically wrong value (priority=99 instead of 1-5, a deadline in the past, a tag that doesn't exist). DRF serialisers catch this:

- The tool output goes directly into a DRF serialiser
- The serialiser validates field values, ranges, foreign key existence, enum membership
- If validation fails, the error is logged in `AIInteraction.actions_taken` with `status: validation_failed` and the specific error message
- The user sees: "I tried to create a task but the priority was out of range. Here's what I suggested — want to fix it?"

This is your safety net. Tool use handles structure. DRF handles semantics.

---

## Layer 3: Retry Logic (Without Infinite Loops)

When a tool call produces invalid output (Layer 2 catches a validation error):

**Retry strategy:**
1. First attempt: call the LLM with the original prompt + tool definitions
2. If validation fails: retry ONCE, appending the error message to the conversation — "Your previous tool call failed validation: [error]. Please correct and try again."
3. If second attempt also fails: **stop. Do not retry again.** Log the failure, flag it for user review, and surface it as: "I couldn't complete this action automatically. Here's what I tried — want to do it manually?"

**Max retries: 1.** This is a hard cap. No configuration option to increase it. One retry catches 95% of fixable errors (the LLM sees what went wrong and corrects it). A second retry almost never helps — if the LLM failed twice with error feedback, it will keep failing. Infinite loops are impossible because the cap is hardcoded.

**Implementation:** a simple Python function:

```
def call_with_retry(prompt, tools, max_retries=1):
    for attempt in range(max_retries + 1):
        response = call_llm(prompt, tools)
        tool_calls = extract_tool_calls(response)
        results = validate_and_execute(tool_calls)  # DRF validation
        if all(r.success for r in results):
            return results
        # Add error feedback to prompt for retry
        prompt = append_error_context(prompt, results)
    return flag_for_user_review(results)
```

That's the entire retry system. ~20 lines of real code. No framework needed.

---

## Why NOT OpenClaw

"Should I use OpenClaw since it can handle structured output?"

**No. Here's the concrete comparison:**

| Concern | OpenClaw | Your Code (Tool Use + DRF) |
|---------|----------|---------------------------|
| Structured output | Uses tool use under the hood | You use tool use directly — same mechanism |
| Validation | Its own validation layer | DRF serialisers — you already have these |
| Retry logic | Built-in retry with backoff | 20 lines of Python with a hard cap |
| Learning curve | New framework, new abstractions, new debugging surface | Zero — you already know Django, DRF, and the Claude SDK |
| Debugging | Black box retry/validation you didn't write | Your code, your logs, your breakpoints |
| Dependency | Another package to track, update, and debug when it breaks | Just the `anthropic` SDK (you need this anyway) |

OpenClaw wraps the exact same tool_use API you'd call directly. It adds convenience methods for things you can write in 20-50 lines of Python. The trade-off is: less code vs. more dependency, more abstraction, harder debugging. For a solo builder, write the 50 lines. You'll understand every failure mode.

**The skill file approach (`skills/api_contract.md`) is complementary, not a replacement.** The skill file tells the LLM what actions are available and what they mean. Tool use definitions tell the LLM the exact schema. Both are needed. The skill file provides context ("when the user asks to create a task, use the create_task tool"). The tool definition provides structure ("create_task requires title:string, priority:int(1-5)").

---

## How Agents Talk to Django

There are two paths. Use both, for different purposes.

### Path 1: Filesystem (media/) — For Markdown Content

Agents READ and WRITE markdown files directly in `media/`. This is for:
- Loading skill prompts (`media/skills/messaging.md`)
- Reading user notes (`media/notes/canonical/some-note.md`)
- Writing summaries (`media/summaries/2026-03/weekly-12.md`)
- Updating the behavioural profile (`media/profiles/user.md`)
- Writing draft exports (`media/exports/weekly-report-2026-w12.md`)

No API call needed. The agent process runs on the same VPS as Django. It has direct disk access. This is the fastest, cheapest, and most reliable path for unstructured content.

### Path 2: Django REST API — For Structured Data

Agents POST/PATCH/GET structured data via the API. This is for:
- Creating tasks: `POST /api/v1/tasks/`
- Logging interactions: `POST /api/v1/people/:id/interactions/`
- Recording mood: `POST /api/v1/mood/log/`
- Marking tasks complete: `POST /api/v1/tasks/:id/complete/`
- Fetching context: `GET /api/v1/daily/morning/`

The agent makes HTTP calls to Django just like the React or Expo apps would. Django validates the payload, saves to database, and returns the result.

**However** — for background Celery tasks running in the same Django process, skip HTTP entirely. Use the ORM directly via service functions. The tool_use output is a Python dict → pass it straight to the serialiser → save. No HTTP overhead. The REST API is for the interactive chat path (where the LLM response needs to cross a process boundary).

---

## The Tool Definitions Document

Create a Python module at `server/intelligence/tools.py` that defines all available tools as Claude/GPT-compatible JSON schemas. This module is the single source of truth for what the LLM can do. Each tool maps to a DRF serialiser and a service function.

Example shape (not code, just the concept):

- Tool: `create_task` → Serialiser: `TaskCreateSerializer` → Service: `tasks.services.create_task()`
- Tool: `log_interaction` → Serialiser: `InteractionSerializer` → Service: `people.services.log_interaction()`
- Tool: `complete_task` → Serialiser: `TaskCompleteSerializer` → Service: `tasks.services.complete_task()`

The router loads only the tools relevant to the classified intent. A task-creation request gets `create_task` and `update_task`. A relationship query gets `log_interaction` and `create_reminder`. You never send all tools in every call.

---

## The Skill File's Role

`media/skills/api_contract.md` still exists, but its job changes. It is NOT the schema definition (tool definitions handle that). It is **behavioural guidance:**

- "When the user says 'remind me', use the create_task tool with a deadline, not the create_reminder tool"
- "When logging an interaction where someone didn't answer, set effort_logged=true"
- "When creating Canonical-tagged tasks, always also check for related GitHub PRs"

Think of it as: tool definitions = the structure, skill files = the judgment.

---

## Agent Authentication

Agents calling the Django API authenticate with a service token — a long-lived API key stored in environment variables. Not JWT (too short-lived for background processes). A simple token in the `Authorization` header, validated by a custom DRF authentication class. One token per agent type (background worker, interactive chat, scheduled analysis).

---

## What the Agent Returns (Standard Action Format)

Every LLM call uses tool_use. The raw API response contains structured tool calls. Your Python code extracts them and executes:

```
# Claude returns tool_use blocks like:
{
  "type": "tool_use",
  "name": "create_task",
  "input": {
    "title": "Follow up with Leo about partnership",
    "priority": 3,
    "tags": ["precision_drones", "followup"],
    "deadline": "2026-03-30"
  }
}
```

Your code: extract → validate via DRF serialiser → save → log in AIInteraction → return result to user.

If confidence is below a threshold (0.7), flag for user confirmation before executing. Confidence is either explicitly returned by the LLM (if you add a `confidence` field to your tool schema) or estimated based on the number of hedging phrases in the text response.

---

## Will This Be Accurate?

Yes. With tool use, the question shifts from "will the JSON be valid?" (yes, always) to "will the values be sensible?" (almost always, and DRF catches the rest). Concretely:

- **Structure:** guaranteed by tool use API — never malformed JSON
- **Field presence:** guaranteed by tool schema — required fields always present
- **Type correctness:** guaranteed by tool schema — integers are integers, strings are strings
- **Value validity:** validated by DRF — priority 1-5, valid dates, existing foreign keys
- **Semantic correctness:** this is where skill files help — "should this be priority 2 or 4?" is a judgment call the LLM gets better at as you version the skill files based on your corrections

The failure rate for tool_use + DRF validation is effectively zero for structural issues and very low for semantic issues. Log everything, review weekly, update skills. The system self-improves.

"""
Anthropic tool schemas for the capture pipeline.

Claude receives these schemas and returns tool_use blocks.
Django post-processes the output: resolves @handles → Contact IDs,
resolves /slugs → Project IDs, then validates through DRF serializers.
"""

CREATE_TASK_TOOL = {
    "name": "create_task",
    "description": (
        "Create a structured task from the user's capture note. "
        "Return @handles and /slugs exactly as written — never resolve them to IDs. "
        "Call this tool ONCE PER DISTINCT ACTION — emit as many calls as needed, no limit. "
        "When in doubt whether two actions are separate tasks, split them."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": (
                    "Rewrite the user's input into a concise task title starting with an imperative verb. "
                    "Treat the user's input as raw material — never echo filler phrases like 'I need to', "
                    "'should probably', 'there's a', or 'I was thinking about'. "
                    "Condense to: verb + object + key qualifier only. Max 8 words. "
                    "Examples: 'Review auth PR', 'Submit Q2 forecast', 'Chase Acme invoice', "
                    "'Call @alice re: contract', 'Fix staging nginx config'."
                ),
            },
            "job_context": {
                "type": "string",
                "description": "Echo the job_context slug provided in the system context exactly — never override or infer it.",
            },
            "priority": {
                "type": "integer",
                "minimum": 1,
                "maximum": 5,
                "description": (
                    "1 = highest urgency. Default 3. "
                    "Use 1–2 for: urgent, asap, critical, today, hard deadline. "
                    "Use 4–5 for: someday, low priority, nice-to-have."
                ),
            },
            "deadline": {
                "type": "string",
                "description": (
                    "ISO 8601 datetime: YYYY-MM-DDTHH:MM:00. "
                    "Convert relative dates (friday, next week, 25 april) using today's date in context. "
                    "Default time component: T23:59:00. Omit field entirely if no deadline mentioned."
                ),
            },
            "estimated_minutes": {
                "type": "integer",
                "description": (
                    "Estimated minutes to complete. "
                    "Defaults by type if not specified: follow-up 10, quick call 30, review 45, draft 60, deep work 120."
                ),
            },
            "collaborators": {
                "type": "array",
                "items": {"type": "string"},
                "description": (
                    "List of @handles for people involved in this task. "
                    "A 'Known contacts' list is provided in the system context — "
                    "use it to resolve names or approximate spellings in the text to the correct @handle. "
                    "If any person is mentioned in the text (or appears in the title), collaborators must be included. "
                    "If you put @someone in the title, include @someone in collaborators too. "
                    "If a name in the text matches or closely resembles a known contact's full name, "
                    "return their @handle. "
                    "If no match is found, return the name as written (Django will flag it as unresolved). "
                    "Omit field entirely if no people are mentioned."
                ),
            },
            "project_slug": {
                "type": "string",
                "description": (
                    "The /slug from the text, without the leading slash. "
                    "Example: if user wrote '/tender-q2', return 'tender-q2'. "
                    "Omit field entirely if no /slug in text."
                ),
            },
            "ai_description": {
                "type": "string",
                "description": (
                    "Optional markdown context to attach to the task. "
                    "Use this for: numbered steps to complete the task, "
                    "key talking points from meeting notes, a summary of the GitHub issue, "
                    "reproduction steps for a bug, or any other reference material "
                    "that will help the user when they actually work on the task. "
                    "Format as markdown (headings, bullets, code blocks are fine). "
                    "Omit entirely for simple tasks that need no elaboration."
                ),
            },
        },
        "required": ["title", "job_context", "priority"],
    },
}

ALL_TOOLS = [CREATE_TASK_TOOL]

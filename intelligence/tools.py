"""
Anthropic tool schemas for the capture pipeline.

Claude receives these schemas and returns tool_use blocks.
Django post-processes the output: resolves @handles -> Contact IDs,
resolves /slugs -> Project IDs, then validates through DRF serializers.
"""

CREATE_TASK_TOOL = {
    "name": "create_task",
    "strict": True,
    "description": (
        "Create a structured task from the user's capture note. "
        "Return @handles and /slugs exactly as written - never resolve them to IDs. "
        "If a voice capture includes the phrase 'Hey Adam', treat it as the user addressing "
        "the assistant/LLM or as a wake phrase, not as a person, collaborator, or task content. "
        "Call this tool once per independent outcome. When several actions are ordered steps "
        "toward one outcome, create ONE parent task and put the steps in its subtasks array; "
        "do not emit duplicate top-level calls for those steps. Always include subtasks: use an "
        "empty array for an atomic task. Emit separate calls only for actions that can stand alone."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": (
                    "Rewrite the user's input into a concise task title starting with an imperative verb. "
                    "Treat the user's input as raw material - never echo filler phrases like 'I need to', "
                    "'should probably', 'there's a', or 'I was thinking about'. "
                    "Condense to: verb + object + key qualifier only. Max 8 words. "
                    "Examples: 'Review auth PR', 'Submit Q2 forecast', 'Chase Acme invoice', "
                    "'Call @alice re: contract', 'Fix staging nginx config'."
                ),
            },
            "job_context": {
                "type": "string",
                "description": (
                    "Choose one slug from the available job_context_options in the system context. "
                    "Prefer the provided default job_context when the note is ambiguous, but override it "
                    "when the note clearly belongs to a different context. Examples: family, daughter, "
                    "cooking, personal errands, or home tasks should use a personal context if available."
                ),
            },
            "priority": {
                "type": "integer",
                "description": (
                    "1 = highest urgency, 5 = lowest. Score by consequence + time pressure. "
                    "Do NOT default to 3 — judge each capture by its actual content. "
                    "1: critical / blocker, deadline today, real harm if missed. "
                    "2: this week, important, has a deadline or known stakeholder waiting. "
                    "3: standard meaningful work, no specific urgency markers (true middle, not a fallback). "
                    "4: nice-to-have, vague timing, low downside if delayed. "
                    "5: someday, optional, can sit indefinitely. "
                    "Examples: 'submit KCAA cover letter by friday' = 2, "
                    "'review draft PR' = 3, "
                    "'maybe explore that grafana dashboard sometime' = 5, "
                    "'fix bug breaking prod' = 1."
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
                    "A Known Contacts list is appended to the user message - "
                    "each entry has handle, name, aliases, desc, and context. "
                    "RULE: for every person mentioned in the text or title, "
                    "check the Known Contacts list and use their exact handle if you match them "
                    "by name, handle, alias, OR desc field. "
                    "For voice captures, names may be spoken without @mentions; only match them "
                    "to Known Contacts when confidence is high. "
                    "Never treat 'Hey Adam' as a collaborator; that phrase refers to the assistant/LLM. "
                    "Example: desc says 'my daughter', note says 'for my daughter' - match, use that handle. "
                    "If you put @someone in the title, include @someone in collaborators too. "
                    "If no match is found in the list, return the name as written. "
                    "Omit field entirely if no people are mentioned."
                ),
            },
            "project_slug": {
                "type": "string",
                "description": (
                    "The /slug from the text, without the leading slash. "
                    "Example: if user wrote '/tender-q2', return 'tender-q2'. "
                    "For voice captures, if the user speaks a project name without /slug syntax, "
                    "match it to a Known Project slug only when confidence is high. "
                    "Omit field entirely if no project is clearly referenced."
                ),
            },
            "new_project": {
                "type": "object",
                "description": (
                    "Create and attach a new project only when the user explicitly asks for a "
                    "new project (for example, 'put this in a new project called SSDLC'). "
                    "Use project_slug instead when the user refers to a Known Project. Never set "
                    "both project_slug and new_project."
                ),
                "properties": {
                    "title": {
                        "type": "string",
                        "description": "The project name requested by the user. Max 255 characters.",
                    },
                    "description": {
                        "type": "string",
                        "description": (
                            "A concise description of the project's intended outcome, grounded in "
                            "the capture. Omit when the capture provides no useful description."
                        ),
                    },
                },
                "required": ["title"],
                "additionalProperties": False,
            },
            "subtasks": {
                "type": "array",
                "description": (
                    "Ordered, concrete steps required to complete this parent task. Use this when "
                    "the capture describes a sequence, explicitly asks for subtasks, or contains "
                    "dependent actions toward one outcome. Preserve dependency order. Each title "
                    "must start with an imperative verb and be no more than 8 words. Return an "
                    "empty array for a genuinely atomic task. Never place subtask JSON in a string "
                    "field."
                ),
                "items": {
                    "type": "object",
                    "properties": {
                        "title": {
                            "type": "string",
                            "description": "Concise imperative subtask title. Max 8 words.",
                        }
                    },
                    "required": ["title"],
                    "additionalProperties": False,
                },
            },
            "ai_description": {
                "type": "string",
                "description": (
                    "Structured markdown context for the task. "
                    "Always populate this unless the input is a bare one-liner with zero context (e.g. 'buy milk'). "
                    "Use the project context, open tasks, and known contacts injected in the system prompt "
                    "to make this specific -- never generic. "
                    "Format as exactly two sections:\n\n"
                    "## Summary\n"
                    "1-3 sentences. What this task is, why it matters right now, and any relevant context "
                    "from the injected project/contact data. "
                    "Reference open tasks, deadlines, or people by name if they are relevant. "
                    "Do not restate the task title.\n\n"
                    "## Suggestions\n"
                    "3-5 bullets. Concrete, specific next steps. "
                    "Pull from the injected context -- e.g. 'Check open task X first', "
                    "'Ping @handle about Y', 'Deadline conflicts with Z'. "
                    "For bug reports: list reproduction steps or acceptance criteria. "
                    "For meeting notes: extract decisions and blockers. "
                    "Never write vague bullets like 'consider the requirements' or 'check with the team'."
                ),
            },
            "status": {
                "type": "string",
                "enum": ["active", "completed"],
                "description": (
                    "Set to 'completed' when the user is reporting work already done, not creating future work. "
                    "Strong completed signals include past-tense phrases such as 'closed the PR', 'responded to', "
                    "'sent the email', 'submitted', 'fixed', 'paid', 'called', 'finished', 'resolved', or 'merged'. "
                    "Set to 'active' for future or intended work: 'need to', 'should', 'todo', 'remind me', "
                    "'respond to', 'close the PR', 'send', 'submit'. Default active when unsure."
                ),
            },
            "completion_signal": {
                "type": "string",
                "description": (
                    "Required when status is completed. Copy the exact short phrase from the user's capture that "
                    "proved the work is already done. Max 100 chars. Examples: 'closed the PR', "
                    "'responded to Sarah', 'sent the invoice'. Omit when status is active."
                ),
            },
            "confidence": {
                "type": "number",
                "description": (
                    "Confidence that the task status is correct. Use >=0.85 only when the wording clearly says the "
                    "work already happened. Use lower confidence for ambiguous tense or mixed notes."
                ),
            },
            "is_high_stakes": {
                "type": "boolean",
                "description": (
                    "True only when the user's wording signals real consequences if this task slips: "
                    "money on the line, a partnership or deal at risk, a regulatory or legal deadline, "
                    "a client or stakeholder explicitly waiting, or any phrase like 'critical', "
                    "'cannot miss', 'breaks if late', 'lose the contract'. "
                    "Mere urgency (priority 1) is NOT enough by itself - high-stakes requires a downside. "
                    "Default false. Omit when in doubt - the user can flag it manually."
                ),
            },
            "stakes_reason": {
                "type": "string",
                "description": (
                    "Short phrase (max 200 chars) explaining the concrete downside if this task slips. "
                    "Required when is_high_stakes is true. "
                    "Examples: 'Tender deadline is final; missing it loses the bid', "
                    "'Partner blocked on this PR before they can ship Friday', "
                    "'Filing window with KCAA closes Tuesday'. "
                    "Omit entirely when is_high_stakes is false."
                ),
            },
        },
        "required": ["title", "job_context", "priority", "subtasks"],
        "additionalProperties": False,
    },
    "input_examples": [
        {
            "title": "Publish secure development standards",
            "job_context": "canonical",
            "priority": 3,
            "estimated_minutes": 120,
            "new_project": {
                "title": "SSDLC",
                "description": "Document and roll out the organisation's secure development standards.",
            },
            "subtasks": [
                {"title": "Draft security standards document"},
                {"title": "Request engineering review"},
                {"title": "Publish approved security standards"},
            ],
            "status": "active",
            "confidence": 0.96,
        },
        {
            "title": "Review authentication pull request",
            "job_context": "canonical",
            "priority": 3,
            "project_slug": "platform-security",
            "subtasks": [],
            "status": "active",
            "confidence": 0.95,
        },
    ],
}

CREATE_TRANSACTION_TOOL = {
    "name": "create_transaction",
    "description": (
        "Create a single finance transaction from the user's capture note. "
        "Emit exactly one tool call per capture. If the note contains multiple money events, "
        "do not guess - return no tool call. "
        "Only the 5 required fields must be set. Omit any optional field you are not confident about; "
        "the server will fill defaults. Prefer omission over guessing."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "amount_kes": {
                "type": "number",
                "description": "Transaction amount in Kenyan shillings.",
            },
            "direction": {
                "type": "string",
                "enum": ["in", "out"],
                "description": "Use 'in' for income or refunds received, 'out' for spend or money sent.",
            },
            "note": {
                "type": "string",
                "description": "Short plain-language note preserving the user's intent. Max 200 chars.",
            },
            "occurred_at": {
                "type": "string",
                "description": (
                    "Optional ISO 8601 datetime for when the spend, receipt, or promise happened. "
                    "Use when the note clearly anchors the event in time. Omit otherwise."
                ),
            },
            "context_slug": {
                "type": "string",
                "description": "Echo the provided job context slug unless the note clearly indicates a different context.",
            },
            "confidence": {
                "type": "number",
                "minimum": 0,
                "maximum": 1,
                "description": "Confidence in the structured transaction. If below 0.7, the server will reject auto-capture.",
            },
            "status": {
                "type": "string",
                "enum": ["paid", "pending"],
                "description": (
                    "Optional. Defaults to 'paid'. "
                    "Use 'pending' when the action is clearly in the future or not yet done: "
                    "imperative verbs without a past tense signal ('send', 'pay', 'transfer', 'buy') "
                    "or explicit future time ('by Friday', 'tomorrow', 'next week'). "
                    "Use 'paid' when the action is clearly past ('spent', 'paid', 'bought', 'sent', 'received'). "
                    "When in doubt with no time signal, prefer 'pending'."
                ),
            },
            "is_prespent": {
                "type": "boolean",
                "description": (
                    "Optional. Set true when the note describes a promise or future money obligation that "
                    "has NOT yet been sent or paid. Examples: 'I promised', 'I told him I would send', "
                    "'I owe her next week'. Leave false or omit when the money already moved."
                ),
            },
            "payment_method": {
                "type": "string",
                "enum": ["mpesa", "card", "credit_card", "cash", "bank_transfer", "unknown"],
                "description": "Optional. Only set when the note clearly signals the method (e.g. 'mpesa to', 'swiped card', 'cash at til'). Omit otherwise.",
            },
            "provider_reference": {
                "type": "string",
                "description": (
                    "Optional external transaction reference from an M-Pesa or bank confirmation SMS. "
                    "Examples: 'UEL8V59YG9', 'QAB12CD345'. Use only the compact reference/code, uppercase, "
                    "with no spaces or punctuation. Omit if no transaction reference is visible."
                ),
            },
            "counterparty": {
                "type": "string",
                "description": (
                    "The person, merchant, or entity on the other side of the transaction. "
                    "Set this whenever the note names or implies one - do not omit. "
                    "Examples: 'sister', 'mum', 'dad', 'wife', 'friend', '@handle', 'Naivas', 'KCB', 'landlord', 'mechanic'. "
                    "Use the exact word or name from the note. Do not invent one if not mentioned."
                ),
            },
            "counterparty_handle": {
                "type": "string",
                "description": (
                    "The handle of the counterparty from the Known Contacts list (no @ symbol). "
                    "RULE: if you matched the counterparty to anyone in the Known Contacts list - "
                    "by name, handle, alias, OR desc field - you MUST set this field. "
                    "Example: desc says 'my daughter', note says 'for my daughter' -> match, set handle. "
                    "Setting `counterparty` to a known contact's name without also setting this field is wrong. "
                    "Omit ONLY when the counterparty is a merchant, business, or someone not in the Known Contacts list."
                ),
            },
            "promised_to": {
                "type": "string",
                "description": (
                    "Optional. Use for promissory captures when is_prespent=true. "
                    "If the user mentions a contact with @handle, return that exact handle here. "
                    "If no saved contact exists and the user names a relation or free-text person, return the plain label here "
                    "(for example 'sister', 'friend', 'neighbor')."
                ),
            },
            "location_class": {
                "type": "string",
                "enum": ["at_home", "out_of_home", "unknown"],
                "description": (
                    "Set this whenever the spatial context can be inferred - do not omit when the context is obvious. "
                    "Use 'out_of_home' when the spend clearly happened away from home: supermarket, shop, mall, "
                    "restaurant, bar, club, petrol station, pharmacy, hospital, office, market, CBD, town, matatu, "
                    "uber, delivery pickup, or any named place. "
                    "Use 'at_home' when the spend is a delivery, subscription, or home utility (Netflix, KPLC, water bill, rent). "
                    "Use 'unknown' only when there is genuinely no spatial signal at all."
                ),
            },
            "alcohol_involved": {
                "type": "boolean",
                "description": "Optional. Set true only when alcohol is explicit or strongly implied (beer, drinks, bar, club, pombe, jiweke). Omit otherwise.",
            },
            "social_context": {
                "type": "string",
                "description": (
                    "Optional. Slug from the social_context list injected in the system context. "
                    "Only use a slug that appears in that list - never invent. "
                    "Omit the field when the note does not clearly signal social context."
                ),
            },
            "income_source": {
                "type": "string",
                "description": "Optional. Slug of the matching income source from the list in context. Only set when direction='in' and a clear match exists.",
            },
            "prespent_context_tag": {
                "type": "string",
                "enum": ["drunk_promise", "sober_promise", "committed_obligation"],
                "description": (
                    "Optional. Required when is_prespent=true. "
                    "Use 'drunk_promise' for promises made while drinking, 'sober_promise' for normal verbal promises, "
                    "and 'committed_obligation' for established obligations the user has already accepted."
                ),
            },
            "due_on": {
                "type": "string",
                "description": (
                    "Optional due date for promissory obligations. Use YYYY-MM-DD when the note gives a clear due date such as "
                    "'tomorrow', 'on the 25th', or 'next Friday'. Omit otherwise."
                ),
            },
            "envelope_name": {
                "type": "string",
                "description": "Optional. Envelope name hint based on the actual envelopes listed in context. Omit if no clear match.",
            },
            "trigger_kinds": {
                "type": "array",
                "items": {
                    "type": "string",
                    "enum": [
                        "spatial_alcohol_out",
                        "dual_pressure",
                        "telescoping_envelope",
                        "phantom_debt_settle_soon",
                        "paycheck_day_minus_one",
                        "arsenal_fixture_weekend",
                        "cash_advance_tax",
                        "builder_inactive",
                    ],
                },
                "description": (
                    "Optional. Zero or more derived trigger kinds directly evidenced by the capture note. "
                    "Only return values from the trigger list injected in the system context. "
                    "Use this for note-local signals such as bar/drinks out, watching the Arsenal match, "
                    "or an explicit cash-advance mention. Return an empty array or omit the field if none apply."
                ),
            },
            "debt_id": {
                "type": "integer",
                "description": (
                    "Optional. Set to the id of the debt from the active debts list in context when this "
                    "transaction is a repayment towards a named debt. Omit for all other transactions."
                ),
            },
            "new_debt": {
                "type": "object",
                "description": (
                    "Set when the note describes the user taking on a new loan or borrowing money. "
                    "Do NOT set for repayments. The transaction amount_kes is used as the principal."
                ),
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "Short descriptive name, e.g. 'KCB Loan', 'Tala Loan', 'Family Loan from Dad'.",
                    },
                    "kind": {
                        "type": "string",
                        "enum": ["revolving", "mobile", "family", "friends", "bank_term"],
                        "description": "Use 'mobile' for Tala/Fuliza/Branch, 'family' for loans from immediate family (parents, siblings, spouse), 'friends' for loans from friends or social acquaintances, 'bank_term' for bank loans, 'revolving' for credit cards.",
                    },
                },
                "required": ["name", "kind"],
            },
        },
        "required": [
            "amount_kes",
            "direction",
            "note",
            "context_slug",
            "confidence",
        ],
    },
}

CREATE_MOOD_TOOL = {
    "name": "create_mood",
    "description": (
        "Create a mood signal related to a capture. "
        "Use this only when the user's note contains an emotional signal. "
        "For finance capture, emit this after create_transaction with role='spend' "
        "and source_kind='finance_capture'."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "score": {
                "type": "integer",
                "minimum": 0,
                "maximum": 5,
                "description": "Optional valence score from 0 empty to 5 bright. Omit if not clear.",
            },
            "energy": {
                "type": "integer",
                "minimum": 0,
                "maximum": 5,
                "description": "Optional activation score from 0 flat to 5 wired. Omit if not clear.",
            },
            "labels": {
                "type": "array",
                "items": {
                    "type": "string",
                    "enum": [
                        "angry",
                        "sad",
                        "anxious",
                        "guilty",
                        "ashamed",
                        "celebratory",
                        "happy",
                        "burnout",
                        "restless",
                        "lonely",
                        "overstimulated",
                        "clear",
                        "grounded",
                        "appreciated",
                        "procrastinating",
                        "hyperfocused",
                        "rejected",
                        "criticized",
                        "dismissed",
                        "tired",
                        "hungry",
                    ],
                },
                "description": "One or more mood labels inferred directly from the note. Never use neutral.",
            },
            "note": {
                "type": "string",
                "description": "Optional short note preserving the emotional wording from the capture.",
            },
            "role": {
                "type": "string",
                "enum": ["standalone", "pre", "during", "post", "spend", "inferred"],
                "description": "Use spend for finance capture mood.",
            },
            "source_kind": {
                "type": "string",
                "enum": [
                    "manual_ui",
                    "focus_session_ui",
                    "finance_capture",
                    "meeting_post_capture",
                    "agent_inferred",
                    "voice",
                ],
                "description": "Use finance_capture for finance capture mood.",
            },
            "transaction_id": {
                "type": "integer",
                "description": "Set by the server after create_transaction succeeds. Omit in the model response.",
            },
            "focus_session_id": {"type": "integer"},
            "meeting_id": {"type": "integer"},
            "task_id": {"type": "integer"},
        },
        "required": ["labels", "role", "source_kind"],
    },
}

CREATE_DISTRACTION_TOOL = {
    "name": "create_distraction",
    "description": (
        "Log a single distraction event within a focus session. "
        "Emit one call per distraction event. "
        "at_seconds is the offset in seconds from session start."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "type": {
                "type": "string",
                "enum": [
                    "mattermost",
                    "phone",
                    "email",
                    "social_media",
                    "person",
                    "hunger",
                    "fatigue",
                    "anxiety",
                    "hyperfocus_drift",
                    "environment",
                    "other",
                ],
                "description": "Category of distraction. Use hyperfocus_drift when the user got pulled into a different intense task.",
            },
            "at_seconds": {
                "type": "integer",
                "minimum": 0,
                "description": "Seconds from session start when the distraction occurred. Compute from session_started_at if a clock time is given; otherwise use elapsed_seconds from context.",
            },
            "note": {
                "type": "string",
                "description": "Short verbatim phrase from the user's text describing the distraction. Max 100 chars.",
            },
        },
        "required": ["type", "at_seconds"],
    },
}

UPDATE_SESSION_NOTES_TOOL = {
    "name": "update_session_notes",
    "description": (
        "Append text to a focus session's notes field. "
        "Use for observations, ideas, tasks remembered, or anything that is not a distraction event or emotional signal."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "append": {
                "type": "string",
                "description": "The text to append to the session notes. Preserve the user's wording. Do not rewrite into a task title.",
            },
        },
        "required": ["append"],
    },
}

ALL_TOOLS = [CREATE_TASK_TOOL]
FINANCE_CAPTURE_TOOLS = [CREATE_TRANSACTION_TOOL, CREATE_MOOD_TOOL]
FOCUS_REVIEW_TOOLS = [CREATE_DISTRACTION_TOOL, CREATE_MOOD_TOOL, UPDATE_SESSION_NOTES_TOOL]

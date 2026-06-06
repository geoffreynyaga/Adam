"""
Audit logging for AI capture flows.

Writes one structured record per capture showing the raw user input and the
Claude tool-call output. Records go to the dedicated "capture" logger, which
production routes to logs/capture.log (see ADAM/settings/production.py).

This is a thin, defensive wrapper: logging must never break a capture, so all
failures here are swallowed.
"""

import json
import logging

capture_logger = logging.getLogger("capture")


def log_capture_io(channel, *, user, source, raw, output, extra=None):
    """Record one capture input/output pair.

    channel: short string identifying the flow, e.g. "finance" or "task".
    user:    the request user (only the id is logged).
    source:  "voice", "web", "text", "bulk", etc.
    raw:     the raw input text sent to Claude.
    output:  JSON-serialisable summary of Claude's tool calls.
    extra:   optional dict merged into the record.
    """
    try:
        record = {
            "channel": channel,
            "user_id": getattr(user, "id", None),
            "source": source,
            "input": raw,
            "output": output,
        }
        if extra:
            record.update(extra)
        capture_logger.info(json.dumps(record, default=str, ensure_ascii=False))
    except Exception:  # pragma: no cover - logging must not break capture
        capture_logger.exception("capture logging failed channel=%s", channel)

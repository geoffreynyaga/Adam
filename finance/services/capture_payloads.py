from typing import Any


def duplicate_capture_payload(duplicate: dict) -> dict[str, Any]:
    return {
        "error": duplicate["message"],
        "duplicate_check": {
            "state": "duplicate",
            "reason": duplicate["reason"],
            "transaction": duplicate["transaction"],
        },
    }


def candidate_for_decision(decision: dict, candidates: list[dict]) -> dict | None:
    candidate_id = decision.get("candidate_id")
    if candidate_id is not None:
        for candidate in candidates:
            if str(candidate.get("id")) == str(candidate_id):
                return candidate
    return candidates[0] if candidates else None


def dedupe_decision_payload(decision: dict, candidates: list[dict]) -> dict[str, Any]:
    candidate = candidate_for_decision(decision, candidates)
    return {
        "error": decision.get("rationale") or "That looks like a duplicate transaction.",
        "duplicate_check": {
            "state": decision.get("decision", "possible_duplicate"),
            "confidence": decision.get("confidence"),
            "rationale": decision.get("rationale"),
            "candidate": candidate,
            "candidates": candidates,
        },
    }


def possible_duplicate_warning(decision: dict, candidates: list[dict]) -> str:
    candidate = candidate_for_decision(decision, candidates)
    if not candidate:
        return decision.get("rationale") or "Possible duplicate transaction."
    return (
        f"Possible duplicate: transaction #{candidate['id']} "
        f"for KES {candidate['amount_kes']} with {candidate.get('counterparty') or 'unknown counterparty'} "
        f"at {str(candidate.get('occurred_at') or '')[:16]}. "
        f"{decision.get('rationale') or ''}"
    ).strip()

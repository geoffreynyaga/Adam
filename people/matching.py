"""
Shared attendee → Contact matching used by the calendar serializer (read path)
and the meeting-notes save view (write path). Centralised so both paths agree
on what counts as a match.

Matching tiers (first hit wins; fuzzy uses a single scored pass):
  1. exact contact.email
  2. attendee email appears as a whitespace-/comma-separated token in contact.aliases
  3. exact contact.full_name (case-insensitive)
  4. fuzzy: best-scoring contact across the pool, using prefix and exact-word
     matches against tokens drawn from the email local part and the calendar
     attendee name. The bar is intentionally high (see _is_fuzzy_pair below)
     because false positives are user-visible and a contact merge is worse
     than a missed link.

The matcher operates on an in-memory list of Contact rows so callers can
prefilter however they want (by user, context, is_active, etc.).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable, Optional

from people.models import Contact

# Split contact full names and aliases on whitespace, commas, and hyphens.
_WORD_SPLIT = re.compile(r'[\s,\-]+')
# Split email local parts on the common separators.
_EMAIL_LOCAL_SPLIT = re.compile(r'[._\-]+')

# Email locals are noisy (hr, ops, team, etc.) so require longer tokens.
# Contact name words (typed by the user) can be shorter — Wu, Lin, Tom.
_EMAIL_TOKEN_MIN = 4
_NAME_WORD_MIN = 3


@dataclass(frozen=True)
class AttendeeMatch:
    contact: Contact
    matched_email: str  # normalised email or attendee-name fallback (used by UI pairing)
    matched_name: str   # raw attendee name as supplied
    is_fuzzy: bool
    tier: int           # 1..4 — the rule that produced the match


def normalise_attendee(attendee: dict) -> tuple[str, str]:
    """Lower-case the email and apply the email-in-name swap.

    Some calendar clients put the address in `name` and leave `email` blank.
    If the email is empty and the name contains '@', treat the name as the
    email so downstream tiers all see consistent data.
    """
    email = str(attendee.get('email') or '').strip().lower()
    name = str(attendee.get('name') or '').strip()
    if not email and '@' in name:
        email = name.lower()
        name = ''
    return email, name


def _email_tokens(email: str) -> list[str]:
    if not email:
        return []
    local = email.split('@', 1)[0]
    return [t for t in _EMAIL_LOCAL_SPLIT.split(local) if len(t) >= _EMAIL_TOKEN_MIN]


def _name_words(name: str) -> list[str]:
    if not name:
        return []
    return [w for w in _WORD_SPLIT.split(name.lower()) if len(w) >= _NAME_WORD_MIN]


def _alias_tokens(aliases: str) -> set[str]:
    """Split aliases into a set of lowercase tokens for boundary-aware lookup."""
    if not aliases:
        return set()
    return {t.lower() for t in _WORD_SPLIT.split(aliases) if t}


def _is_fuzzy_pair(token: str, word: str) -> bool:
    """A token matches a word if it is the word, or a near-prefix of it.

    "near-prefix" means startswith with a length gap of at most 2:
      - christoph → christopher  gap 2  ✓
      - chris     → chrissy      gap 2  ✓ (single hit will not pass the score gate)
      - chris     → christopher  gap 6  ✗
      - jim       → jimmy        token len 3 → filtered out before reaching here
    """
    if word == token:
        return True
    return word.startswith(token) and (len(word) - len(token)) <= 2


def _score(tokens: list[str], words: list[str]) -> tuple[int, int]:
    """Return (matched_pairs, exact_pairs) — both with the prefix predicate
    applied, but exact_pairs only counts where token == word.
    """
    matched = 0
    exact = 0
    for token in tokens:
        for word in words:
            if word == token:
                matched += 1
                exact += 1
                break
            if _is_fuzzy_pair(token, word):
                matched += 1
                break
    return matched, exact


def _fuzzy_passes(pairs: int, exact_pairs: int) -> bool:
    """Decide whether a fuzzy score is strong enough to count as a match.

    Two acceptable shapes:
      - two or more independent token hits (e.g. first + last name align)
      - a single hit, but only if it is an exact word equality

    A single non-exact prefix hit (chris vs chrissy, robert vs roberto) is
    rejected: too ambiguous. The user can fall back to "Save as contact",
    which surfaces the existing row via already_exists.
    """
    if pairs >= 2:
        return True
    if pairs == 1 and exact_pairs == 1:
        return True
    return False


def match_attendee(
    attendee: dict,
    contacts: list[Contact],
) -> Optional[AttendeeMatch]:
    """Match a single attendee to at most one contact from `contacts`.

    Iteration order of `contacts` is the tie-break order for fuzzy ties.
    Pass a deterministically ordered list (e.g. by full_name) for stable
    results across requests.
    """
    email, name = normalise_attendee(attendee)
    if not email and not name:
        return None

    if email:
        for c in contacts:
            if c.email and c.email.lower() == email:
                return AttendeeMatch(c, email, name, is_fuzzy=False, tier=1)

    if email:
        for c in contacts:
            if email in _alias_tokens(c.aliases):
                return AttendeeMatch(c, email, name, is_fuzzy=False, tier=2)

    if name:
        nlow = name.lower()
        for c in contacts:
            if c.full_name.lower() == nlow:
                return AttendeeMatch(
                    c,
                    matched_email=email or nlow,
                    matched_name=name,
                    is_fuzzy=False,
                    tier=3,
                )

    email_toks = _email_tokens(email)
    cal_words = _name_words(name)
    if not email_toks and not cal_words:
        return None

    best_pairs = 0
    best_exact = 0
    best_contact: Optional[Contact] = None
    for c in contacts:
        cwords = _name_words(c.full_name)
        if not cwords:
            continue
        e_pairs, e_exact = _score(email_toks, cwords)
        n_pairs, n_exact = _score(cal_words, cwords)
        pairs = e_pairs + n_pairs
        exact = e_exact + n_exact
        if not _fuzzy_passes(pairs, exact):
            continue
        if (pairs, exact) > (best_pairs, best_exact):
            best_pairs, best_exact, best_contact = pairs, exact, c

    if best_contact is not None:
        return AttendeeMatch(
            best_contact,
            matched_email=email or (name.lower() if name else ''),
            matched_name=name,
            is_fuzzy=True,
            tier=4,
        )

    return None


def match_attendees(
    attendees: Iterable[dict],
    contacts: Iterable[Contact],
    *,
    skip_emails: Iterable[str] = (),
) -> list[AttendeeMatch]:
    """Match a list of attendees, ensuring each contact is paired at most once.

    `skip_emails` is the set of addresses to ignore (typically the user's own).
    """
    contact_list = sorted(contacts, key=lambda c: (c.full_name.lower(), str(c.id)))
    seen: set = set()
    skip = {e.lower() for e in skip_emails if e}
    matches: list[AttendeeMatch] = []

    for attendee in attendees:
        email, _ = normalise_attendee(attendee)
        if email and email in skip:
            continue
        available = [c for c in contact_list if c.id not in seen]
        m = match_attendee(attendee, available)
        if m is None:
            continue
        seen.add(m.contact.id)
        matches.append(m)

    return matches

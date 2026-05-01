# ADHD Foundations for Mood, Focus, and Reports

This document explains why the current architecture exists. It is not a treatment guide. It is a product reasoning layer for future agent iterations.

## Decision-anchored research

Locked decision 1 uses one central `Mood` table instead of one mood table per domain object. Russell Barkley frames ADHD as a disorder of behavioral inhibition and executive self-regulation, not a domain-specific impairment. Thomas Brown similarly models ADHD as cross-cutting executive function impairment across activation, focus, effort, emotion, memory, and action. A single mood stream mapped to many contexts reflects that cross-context carryover. It also avoids false separation where a finance mood and a focus mood are treated as unrelated when they are temporally and cognitively linked.

Locked decision 2 adds dual-axis mood: valence (`score`) and arousal (`energy`). The circumplex model by James Russell argues affect is better represented by valence and activation than by one scalar. In ADHD use, this is practical: anxious-wired and anxious-flat are different execution states even with similar negative valence. That distinction matters for coaching, briefing synthesis, and follow-up task shaping.

Locked decision 3 deprecates `Transaction.mood` and moves spend mood into first-class `Mood` rows. This follows ecological momentary assessment logic in Saul Shiffman et al: event-linked captures are more valid than reconstructed retrospective tags. Keeping spend mood as a separate inline field blocks longitudinal analysis across roles (`spend`, `during`, `post`) and blocks quality controls like source-kind and confidence handling.

Locked decision 4 models `Distraction` with `at_seconds`. ADHD time estimation and temporal monitoring problems are well documented by Barkley and in meta-analyses on time processing deficits (for example, Marta Toplak et al). Counts without timing lose the only signal that can identify early-session collapse versus late-session fatigue. Timing is needed for behavior shaping, not just post-hoc reporting.

Locked decision 5 derives session budget from prior completed effort. This operationalizes time blindness handling. Barkley and Brown both describe impaired prospective timing and planning fallacies in ADHD-like profiles. A static estimate per task ignores prior spent effort and drives repeated overcommit loops. The derived budget is a guardrail against false reset behavior.

Locked decision 6 links meeting acceptance to FocusSession creation, then supports unattended correction. This reflects implementation-intention literature (Peter Gollwitzer): encoding an explicit commitment at the moment of decision improves follow-through. The unattended toggle protects data integrity because attendance intention and attendance reality diverge in real work streams.

Locked decision 7 uses a three-tier agent topology: structured capture, deterministic enrichment, higher-cost synthesis. Gary Klein and allied naturalistic decision work are not ADHD-specific but support keeping critical telemetry extraction in predictable flows under operational pressure. The architecture keeps raw event logging stable while reserving abstraction and narrative for daily and weekly synthesis.

Locked decision 8 ships Reports as existing DailyBriefing rows first. This is an evidence sequencing choice. Before adding new weekly and monthly generators, the system needs stable daily capture quality and traceability. Brown's executive function framing implies interventions should reduce planning overhead, not add parallel reporting pathways prematurely.

Locked decision 9 keeps this phase web-only. This is not a claim about mobile irrelevance. It is a sequencing choice to stabilize vocabulary, schemas, and enrichment behavior first. Expanding capture surfaces before semantic stability increases drift and confounders in downstream analysis.

Locked decision 10 requires model and field docstrings to encode WHY with decision references. This is a governance decision. In iterative agent-assisted codebases, rationale decays faster than syntax. Explicit decision anchors prevent silent architecture drift and reduce future accidental regressions.

RSD labels (`rejected`, `criticized`, `dismissed`, `appreciated`) are treated as load-bearing vocabulary. William Dodson's clinical framing of rejection-sensitive dysphoria is not universally codified in DSM terms, but it is operationally relevant in ADHD care contexts. The system does not diagnose RSD. It records event-proximal social-affect markers that repeatedly predict avoidance, overcorrection, and self-criticism loops in task execution.

Hyperfocus drift is treated as a distinct distraction class, not generic distraction. Clinical and qualitative ADHD literature repeatedly differentiates shallow interruption from deep attentional lock-in on the wrong object. The behavioral consequence differs: drift often produces perceived productivity while violating intended priority, which is exactly what a generic "distracted" flag fails to capture.

## What we deliberately did not build

PHQ-9 and GAD-7 periodic check-ins were excluded. They are validated screening instruments for depression and anxiety severity, not high-frequency execution telemetry. Using them as routine product check-ins risks survey fatigue, construct misuse, and pseudo-clinical overreach.

Biometric and HRV integration was excluded. Wearables can add useful context, but signal quality, device heterogeneity, missingness, and interpretation burden are high. Without a clear intervention protocol, this adds noise and privacy risk faster than actionable value.

Medication window tracking was excluded. While medication timing can be behaviorally relevant, collecting it creates sensitive health-data obligations and can bias user interpretation toward simplistic causality unless paired with careful clinical framing.

Per-task interest scoring was excluded for now. Interest is likely important in ADHD engagement patterns, but adding another subjective axis before baseline mood and distraction quality stabilizes increases input burden and risks low-compliance telemetry.

Body-doubling tagging was excluded. It is potentially useful, but current collaboration and meeting metadata can proxy social execution context sufficiently for this phase. Dedicated tagging can land once retrieval workflows show clear need.

Post-spend follow-up mood prompts were excluded. They are conceptually attractive for anticipated-versus-actual gap analysis, but they introduce delayed prompt burden and response attrition risk. The current phase prioritizes immediate event-linked capture reliability.

## Research-aware future work ranked by evidence weight

1. Multi-row temporal timeline across mood, focus, meetings, and spend events. Evidence weight: high. Reason: temporal coupling is central to ADHD self-regulation models and needed for actionable retrospection.
2. Weekly and monthly report generation from existing daily logs. Evidence weight: medium-high. Reason: supports reflection cadence without requiring new data-entry burden.
3. Mobile capture client over the same API. Evidence weight: medium-high. Reason: improves ecological validity and latency from event to capture.
4. Interest score per task. Evidence weight: medium. Reason: motivational salience is relevant, but measurement reliability and burden remain open.
5. Post-spend follow-up prompts. Evidence weight: medium-low. Reason: potentially insightful but likely high attrition without careful prompt design.
6. Wearables and HRV. Evidence weight: low-medium for this product phase. Reason: integration complexity and confounding currently outweigh expected marginal utility.

## Citation discipline

When adding claims in skills or code comments, name sources directly. Use author names and concept labels, not vague phrasing.

- Russell Barkley: executive inhibition and self-regulation model in ADHD.
- Thomas E. Brown: executive function cluster model.
- James A. Russell: circumplex model of affect (valence and arousal axes).
- William Dodson: clinical framing of rejection-sensitive dysphoria in ADHD populations.
- Saul Shiffman et al: ecological momentary assessment rationale for event-linked self-report.
- Peter Gollwitzer: implementation intentions and commitment encoding effects.
- Marta Toplak et al: ADHD and time processing deficits.

If a claim cannot be tied to a named source, mark it as implementation judgment, not research fact.

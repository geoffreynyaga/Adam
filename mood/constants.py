MOOD_LABELS = [
    # Negative valence
    "angry",
    "sad",
    "anxious",
    "guilty",
    "ashamed",
    # RSD-spectrum (Rejection Sensitive Dysphoria)
    # These matter for ADHD: a critical comment can crater a full day.
    # Without these slugs, mood data conflates RSD crashes with generic sadness
    # and the pattern never surfaces. See claude/research/adhd-foundations.md.
    "rejected",
    "criticized",
    "dismissed",
    # Positive valence
    "celebratory",
    "happy",
    "appreciated",
    # Energy / activation (without direction)
    "burnout",
    "restless",
    "lonely",
    "overstimulated",
    # Attention states
    # hyperfocused: not a distraction, pulled INTO something intensely.
    # Distinguishing it from the ADHD-external distractions in Distraction.type
    # is the whole point: mood says "I was locked in", Distraction says "I drifted".
    "hyperfocused",
    "procrastinating",
    # Physical confounders
    # tired and hungry are top-3 confounders for both spend and focus quality.
    "tired",
    "hungry",
    # Positive grounding states
    "clear",
    "grounded",
]

MOOD_LABEL_CHOICES = [(label, label) for label in MOOD_LABELS]

DISTRACTION_TYPES = [
    "mattermost",
    "phone",
    "email",
    "social_media",
    "person",
    "hunger",
    "fatigue",
    "anxiety",
    # hyperfocus_drift: got pulled into a DIFFERENT intense task.
    # Not a shallow distraction. ADHD-specific. Cost: the original session
    # goal may be abandoned without the user noticing. See plan, Slice 4.
    "hyperfocus_drift",
    "environment",
    "other",
]

DISTRACTION_TYPE_CHOICES = [(t, t) for t in DISTRACTION_TYPES]

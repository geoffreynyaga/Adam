from django.db import models


class JobContextChoices(models.TextChoices):
    """
    Fixed top-level job-context taxonomy used across the product.

    These values are intentionally closed and should not be user-editable.
    Every task, interaction, metric, and related domain record should map to
    exactly one of these contexts so reporting and dual-job balance analytics
    stay consistent across the system.
    """

    CANONICAL = 'canonical', 'Canonical'
    PRECISION_DRONES = 'precision_drones', 'Precision Drones'
    PERSONAL = 'personal', 'Personal'
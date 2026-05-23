import contextlib

from ADAM.settings.base import *

# from ADAM.settings.production import *

with contextlib.suppress(ImportError):
    from ADAM.settings.local import *

from .base import *  # noqa

# Use a fast hasher so create_user() calls in tests don't burn CPU on bcrypt/pbkdf2.
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']

# No browser-reload needed during test runs.
# (local.py adds it; we don't include local.py here.)

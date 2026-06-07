import os

from decouple import Csv, config

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


DEBUG = config("DEBUG", default=False, cast=bool)

TIME_ZONE = "UTC"

USE_TZ = True


CORS_ALLOWED_ORIGINS = config("CORS_ALLOWED_ORIGINS", cast=Csv())
CORS_ORIGIN_ALLOW_ALL = True


CELERY_TIMEZONE = "UTC"

# nginx terminates SSL — tell Django the original request was HTTPS
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# SECURE_SSL_REDIRECT is intentionally off — nginx handles the redirect

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

SECURE_HSTS_SECONDS = 31536000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True


LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "console": {"format": "%(name)-12s %(levelname)-8s %(message)s"},
        "file": {"format": "%(asctime)s %(name)-12s %(levelname)-8s %(message)s"},
        # The capture message is already a JSON record; just prefix a timestamp.
        "capture": {"format": "%(asctime)s %(message)s"},
    },
    "handlers": {
        "console": {"level": "DEBUG", "class": "logging.StreamHandler"},
        "logfile": {
            "level": "DEBUG",
            "class": "logging.handlers.TimedRotatingFileHandler",
            "formatter": "file",
            "filename": os.path.join(BASE_DIR, "logs/logfile.log"),
            "when": "midnight",
            "interval": 1,
            "backupCount": 30,  # keep 30 days of logs
            "utc": True,
        },
        "capturefile": {
            "level": "INFO",
            "class": "logging.handlers.TimedRotatingFileHandler",
            "formatter": "capture",
            "filename": os.path.join(BASE_DIR, "logs/capture.log"),
            "when": "midnight",
            "interval": 1,
            "backupCount": 60,  # keep 60 days of capture input/output audit
            "utc": True,
        },
    },
    "root": {"level": "INFO", "handlers": ["console", "logfile"]},
    "loggers": {
        "": {"level": "DEBUG", "handlers": ["console", "logfile"]},
        # Capture audit trail: raw input + Claude output for finance and task
        # captures. propagate=False keeps it out of the noisy general logfile.
        "capture": {
            "level": "INFO",
            "handlers": ["capturefile", "console"],
            "propagate": False,
        },
    },
}

# AWS settings
from ADAM.aws.conf import *  # noqa: E402  - AWS config must be loaded after LOGGING setup

IS_PROD = True
AWS_QUERYSTRING_AUTH = False

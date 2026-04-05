
import datetime

from decouple import config

AWS_ACCESS_KEY_ID = config("S3_ACCESS_KEY_ID")
AWS_SECRET_ACCESS_KEY = config("S3_SECRET_ACCESS_KEY")

AWS_STORAGE_BUCKET_NAME = config("S3_BUCKET_NAME")
AWS_S3_REGION_NAME = config("S3_REGION_NAME")
AWS_DEFAULT_ACL = "public-read"
AWS_QUERYSTRING_AUTH = False
AWS_S3_FILE_OVERWRITE = False
AWS_PRELOAD_METADATA = True

S3_URL = f"//{AWS_STORAGE_BUCKET_NAME}.s3.amazonaws.com/"
MEDIA_URL = f"https://{AWS_STORAGE_BUCKET_NAME}.s3.amazonaws.com/media/"

two_months = datetime.timedelta(days=61)
date_two_months_later = datetime.date.today() + two_months
expires = date_two_months_later.strftime("%A, %d %B %Y 20:00:00 GMT")

AWS_S3_OBJECT_PARAMETERS = {
    "Expires": expires,
    "CacheControl": f"max-age={int(two_months.total_seconds())}",
}

STORAGES = {
    "default": {
        "BACKEND": "ADAM.aws.utils.MediaRootS3BotoStorage",
    },
    "staticfiles": {
        "BACKEND": "ADAM.aws.utils.StaticRootS3BotoStorage",
    },
}

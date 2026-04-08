import json
import os
import logging
from urllib.parse import urljoin

from django.shortcuts import render

import requests
from decouple import config


logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname((os.path.dirname(os.path.abspath(__file__))))


def _normalize_asset_url(asset_path, base_url=None):
    if not base_url or asset_path.startswith(("http://", "https://")):
        return asset_path

    return urljoin(f"{base_url.rstrip('/')}/", asset_path.lstrip("/"))


def get_js_bundle():
    IS_PROD = config("IS_PROD", default=False, cast=bool)
    logger.info(f"IS_PROD: {IS_PROD}")

    if IS_PROD is False:
        # Local file path
        url = os.path.join(BASE_DIR, "ui/static/ui/manifest.json")
        with open(url, "r") as f:
            manifest = json.load(f)
    else:
        # S3 endpoint for prod
        logger.info("Fetching manifest from S3")
        s3_endpoint = config("S3_ENDPOINT_URL").rstrip("/")
        logger.info(f"S3_ENDPOINT_URL: {s3_endpoint}")
        url = f"{s3_endpoint}/static/ui/manifest.json"
        logger.info(f"Manifest URL: {url}")
        response = requests.get(url, timeout=10)
        if response.status_code == 200:
            manifest = response.json()
        else:
            raise Exception(f"Error fetching manifest from S3: {response.status_code}")

    js_bundle = manifest["main.js"]
    css_bundle = manifest.get("main.css")
    if IS_PROD:
        js_bundle = _normalize_asset_url(js_bundle, s3_endpoint)
        if css_bundle:
            css_bundle = _normalize_asset_url(css_bundle, s3_endpoint)

    logger.info(f"JS bundle URL: {js_bundle}")
    logger.info(f"CSS bundle URL: {css_bundle}")
    return js_bundle, css_bundle


def react_view(request):
    js_bundle, css_bundle = get_js_bundle()

    return render(request, "ui/index.html", {"js_bundle": js_bundle, "css_bundle": css_bundle})

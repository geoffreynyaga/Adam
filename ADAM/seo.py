import json
from urllib.parse import urljoin

from django.conf import settings
from django.http import HttpResponse
from django.templatetags.static import static
from django.views.decorators.http import require_GET


def get_site_url() -> str:
    return getattr(settings, "SITE_URL", "https://adam.geoffreynyaga.com").rstrip("/")


def absolute_site_url(path: str = "/") -> str:
    normalized = path if path.startswith("/") else f"/{path}"
    return f"{get_site_url()}{normalized}"


def absolute_static_url(asset_path: str) -> str:
    url = static(asset_path)
    if url.startswith(("http://", "https://")):
        return url
    if url.startswith("//"):
        return f"https:{url}"
    return urljoin(f"{get_site_url()}/", url.lstrip("/"))


def landing_seo_context() -> dict[str, str]:
    canonical_url = absolute_site_url("/")
    og_image_url = absolute_static_url("logo/og-image.png")
    structured_data = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": "ADAM",
        "alternateName": "Adaptive Daily Action Manager",
        "url": canonical_url,
        "description": (
            "An AI productivity companion built for ADHD that externalises executive "
            "function with a daily War Room brief, single-task focus, and 3-second capture."
        ),
        "operatingSystem": "Web",
        "applicationCategory": "ProductivityApplication",
        "image": og_image_url,
        "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD",
        },
        "author": {
            "@type": "Person",
            "@id": "https://geoffreynyaga.com/#person",
            "name": "Geoffrey Nyaga",
            "url": "https://geoffreynyaga.com/",
        },
    }
    return {
        "canonical_url": canonical_url,
        "og_image_url": og_image_url,
        "structured_data_json": json.dumps(structured_data, indent=2).replace("</", "<\\/"),
    }


@require_GET
def robots_txt_view(request) -> HttpResponse:
    lines = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /ui/",
        "Disallow: /admin/",
        "Disallow: /accounts/",
        "Disallow: /api/",
        "",
        f"Sitemap: {absolute_site_url('/sitemap.xml')}",
        "",
    ]
    return HttpResponse("\n".join(lines), content_type="text/plain; charset=utf-8")


@require_GET
def sitemap_xml_view(request) -> HttpResponse:
    home_url = absolute_site_url("/")
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        "  <url>\n"
        f"    <loc>{home_url}</loc>\n"
        "    <changefreq>weekly</changefreq>\n"
        "    <priority>1.0</priority>\n"
        "  </url>\n"
        "</urlset>\n"
    )
    return HttpResponse(xml, content_type="application/xml; charset=utf-8")


@require_GET
def llms_txt_view(request) -> HttpResponse:
    home_url = absolute_site_url("/")
    content = (
        "# ADAM\n\n"
        "> Adaptive Daily Action Manager: a free AI productivity companion built for ADHD.\n"
        "> ADAM externalises executive function (planning, prioritising, and remembering)\n"
        "> so users can focus on doing one thing at a time.\n\n"
        "## Core Concepts\n\n"
        "- **War Room**: A daily morning mission brief surfacing stale items, urgent work,\n"
        "  pending replies, and the single most important task to start with.\n"
        "- **One Villain at a Time**: Replaces overwhelming task lists with a single\n"
        "  active task framed as a villain to defeat.\n"
        "- **3-Second Capture**: Low-friction voice, raw text, and link capture where AI\n"
        "  automatically extracts context, deadline, priority, and linked people.\n"
        "- **Separated Contexts**: Keeps day job, venture, and personal life separated so\n"
        "  nothing quietly disappears.\n\n"
        "## Public Pages\n\n"
        f"- [Home]({home_url}): Product overview and early access entry point.\n\n"
        "## Author\n\n"
        "- Built by [Geoffrey Nyaga](https://geoffreynyaga.com/).\n"
    )
    return HttpResponse(content, content_type="text/plain; charset=utf-8")

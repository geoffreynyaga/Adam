import json
import re
from unittest.mock import patch

import defusedxml.ElementTree as ET
import pytest


@pytest.mark.django_db
def test_landing_page_seo_metadata(client):
    response = client.get("/")
    assert response.status_code == 200

    html = response.content.decode("utf-8")
    assert '<meta name="description"' in html
    assert '<link rel="canonical" href="https://adam.geoffreynyaga.com/">' in html
    assert (
        '<meta property="og:image" content="https://adam.geoffreynyaga.com/static/logo/og-image.png">'
        in html
    )
    assert '<meta property="og:image:width" content="1200">' in html
    assert '<meta property="og:image:height" content="630">' in html
    assert '<meta name="twitter:card" content="summary_large_image">' in html
    assert 'href="https://geoffreynyaga.com/"' in html
    assert 'href="/docs/"' not in html
    assert "user-scalable=no" not in html
    assert "maximum-scale=1.0" not in html
    assert "noindex" not in html

    match = re.search(
        r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>',
        html,
        flags=re.DOTALL,
    )
    assert match is not None
    data = json.loads(match.group(1))
    assert data["@context"] == "https://schema.org"
    assert data["@type"] == "WebApplication"
    assert data["operatingSystem"] == "Web"
    assert data["applicationCategory"] == "ProductivityApplication"
    assert data["offers"] == {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD",
    }
    assert data["author"] == {
        "@type": "Person",
        "@id": "https://geoffreynyaga.com/#person",
        "name": "Geoffrey Nyaga",
        "url": "https://geoffreynyaga.com/",
    }


@pytest.mark.django_db
def test_landing_page_accessibility_landmarks_and_contrast(client):
    response = client.get("/")
    assert response.status_code == 200

    html = response.content.decode("utf-8")

    # Landmark structure: <nav> before <main>, <footer> after </main>, primary content inside <main>
    nav_pos = html.find("<nav")
    nav_end = html.find("</nav>")
    main_pos = html.find("<main>")
    main_end = html.find("</main>")
    footer_pos = html.find("<footer")
    h1_pos = html.find("<h1")

    assert 0 <= nav_pos < nav_end < main_pos < h1_pos < main_end < footer_pos

    # Primary CTA buttons use WCAG AA contrast (#C2410C with #9A3412 hover)
    assert "bg-[#C2410C] text-white" in html
    assert "hover:bg-[#9A3412]" in html
    assert "bg-[#EA580C] text-white" not in html
    assert "hover:bg-[#C2400A]" not in html

    # Light-background accent text and small labels meet WCAG AA 4.5:1
    assert 'text-xs text-[#C2410C] font-medium pb-2">free · no tricks</span>' in html
    assert 'text-sm text-[#6B7280] block mb-3 leading-none">3:47 AM thought:</span>' in html
    assert 'text-sm text-[#6B7280] block mb-3 leading-none">real story:</span>' in html
    assert 'text-sm text-[#6B7280] block mb-3 leading-none">the worst part?</span>' in html
    assert 'text-sm text-[#9CA3AF] block mb-4 leading-none">every. single. day.</span>' in html
    assert "text-[#D97706]" not in html


def test_robots_txt(client):
    response = client.get("/robots.txt")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/plain")

    body = response.content.decode("utf-8")
    assert "User-agent: *" in body
    assert "Allow: /" in body
    assert "Disallow: /ui/" in body
    assert "Disallow: /admin/" in body
    assert "Disallow: /accounts/" in body
    assert "Disallow: /api/" in body
    assert "Sitemap: https://adam.geoffreynyaga.com/sitemap.xml" in body


def test_sitemap_xml(client):
    response = client.get("/sitemap.xml")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("application/xml")

    root = ET.fromstring(response.content)
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = [el.text for el in root.findall("sm:url/sm:loc", ns)]
    assert locs == ["https://adam.geoffreynyaga.com/"]


def test_llms_txt_is_public_only(client):
    response = client.get("/llms.txt")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/plain")

    body = response.content.decode("utf-8")
    assert "# ADAM" in body
    assert "https://adam.geoffreynyaga.com/" in body
    assert "https://geoffreynyaga.com/" in body
    assert "/docs/" not in body
    for private_term in ("Canonical", "Precision Drones", "KCAA", "Multipass"):
        assert private_term not in body


@pytest.mark.filterwarnings("ignore:.*_UnionGenericAlias.*:DeprecationWarning")
def test_api_schema_has_noindex_headers_and_meta(client):
    docs_response = client.get("/api/schema/")
    assert docs_response.status_code == 200
    assert docs_response["X-Robots-Tag"] == "noindex, nofollow"
    assert '<meta name="robots" content="noindex, nofollow">' in docs_response.content.decode(
        "utf-8"
    )

    yaml_response = client.get("/api/schema/yaml/")
    assert yaml_response.status_code == 200
    assert yaml_response["X-Robots-Tag"] == "noindex, nofollow"


@pytest.mark.django_db
def test_auth_and_ui_pages_are_noindex(client):
    for path in ("/accounts/login/", "/accounts/register/"):
        response = client.get(path)
        assert response.status_code == 200
        assert '<meta name="robots" content="noindex, nofollow">' in response.content.decode(
            "utf-8"
        )

    with patch("ui.views.get_js_bundle", return_value=("/static/ui/main.js", None)):
        ui_response = client.get("/ui/")
    assert ui_response.status_code == 200
    ui_html = ui_response.content.decode("utf-8")
    assert '<meta name="robots" content="noindex, nofollow">' in ui_html
    assert 'property="og:title"' not in ui_html

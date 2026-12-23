from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.shortcuts import redirect, render
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView

from ADAM.seo import (
    landing_seo_context,
    llms_txt_view,
    robots_txt_view,
    sitemap_xml_view,
)
from ui.views import react_view


def landing_view(request):
    if request.user.is_authenticated:
        return redirect("/ui/")
    return render(request, "landing.html", landing_seo_context())


def rapidoc_view(request):
    response = render(
        request,
        "rapidoc.html",
        {
            "schema_url": request.build_absolute_uri("/api/schema/yaml/"),
        },
    )
    response["X-Robots-Tag"] = "noindex, nofollow"
    return response


class NoIndexSpectacularAPIView(SpectacularAPIView):
    def dispatch(self, request, *args, **kwargs):
        response = super().dispatch(request, *args, **kwargs)
        response["X-Robots-Tag"] = "noindex, nofollow"
        return response


urlpatterns = [
    path("robots.txt", robots_txt_view, name="robots-txt"),
    path("sitemap.xml", sitemap_xml_view, name="sitemap-xml"),
    path("llms.txt", llms_txt_view, name="llms-txt"),
    path("admin/", admin.site.urls),
    path("accounts/", include("accounts.urls", namespace="accounts")),
    path("accounts/", include("social_django.urls", namespace="social")),
    path("api/accounts/", include("accounts.api.urls")),
    path("api/core/", include("core.api.urls")),
    path("api/people/", include("people.api.urls")),
    path("api/tasks/", include("tasks.api.urls")),
    path("api/calendar/", include("calendar_app.api.urls")),
    path("api/notes/", include("ui.api.urls")),
    path("api/integrations/", include("integrations.api.urls")),
    path("api/intelligence/", include("intelligence.api.urls")),
    path("api/finance/", include("finance.api.urls")),
    path("api/mood/", include("mood.api.urls")),
    path("api/focus/", include("focus.api.urls")),
    # Schema
    path("api/schema/yaml/", NoIndexSpectacularAPIView.as_view(), name="schema"),
    path("api/schema/", rapidoc_view, name="rapidoc"),
    path("", landing_view, name="landing"),
    re_path(r"ui/.*", react_view, name="react"),
]

if settings.DEBUG:
    urlpatterns += [
        path("__reload__/", include("django_browser_reload.urls")),
    ]
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

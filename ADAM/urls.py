from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.shortcuts import redirect, render
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView

from ui.views import react_view


def landing_view(request):
    if request.user.is_authenticated:
        return redirect("/ui/")
    return render(request, "landing.html")


def rapidoc_view(request):
    return render(
        request,
        "rapidoc.html",
        {
            "schema_url": request.build_absolute_uri("/api/schema/yaml/"),
        },
    )


urlpatterns = [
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
    path("api/schema/yaml/", SpectacularAPIView.as_view(), name="schema"),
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

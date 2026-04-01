from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.generic import TemplateView

from ui.views import react_view

urlpatterns = [
    path('admin/', admin.site.urls),
    path('accounts/', include('accounts.urls', namespace='accounts')),
    path('accounts/', include('social_django.urls', namespace='social')),
    path('api/accounts/', include('accounts.api.urls')),
    path('', TemplateView.as_view(template_name='landing.html'), name='landing'),
     re_path(r"ui/.*", react_view, name="react"),
]

if settings.DEBUG:
    urlpatterns += [
        path('__reload__/', include('django_browser_reload.urls')),
    ]

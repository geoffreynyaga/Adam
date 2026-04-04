from django.conf import settings
from django.contrib import admin
from django.shortcuts import redirect
from django.urls import include, path, re_path

from ui.views import react_view


def landing_view(request):
    if request.user.is_authenticated:
        return redirect('/ui/')
    from django.shortcuts import render
    return render(request, 'landing.html')


urlpatterns = [
    path('admin/', admin.site.urls),
    path('accounts/', include('accounts.urls', namespace='accounts')),
    path('accounts/', include('social_django.urls', namespace='social')),
    path('api/accounts/', include('accounts.api.urls')),
    path('api/people/', include('people.api.urls')),
    path('api/tasks/', include('tasks.api.urls')),
    path('api/notes/', include('ui.api.urls')),

    path('', landing_view, name='landing'),
    re_path(r"ui/.*", react_view, name="react"),
]

if settings.DEBUG:
    urlpatterns += [
        path('__reload__/', include('django_browser_reload.urls')),
    ]

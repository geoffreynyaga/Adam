from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path('admin/', admin.site.urls),
    path('accounts/', include('accounts.urls', namespace='accounts')),
    path('accounts/', include('social_django.urls', namespace='social')),
    path('api/accounts/', include('accounts.api.urls')),
]

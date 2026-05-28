from django.urls import path

from . import views

app_name = "accounts"

urlpatterns = [
    path("login/", views.EmailLoginView.as_view(), name="login"),
    path("register/", views.RegisterView.as_view(), name="register"),
    path(
        "browser-extension/connect/",
        views.BrowserExtensionConnectView.as_view(),
        name="browser-extension-connect",
    ),
    path("logout/", views.LogoutView.as_view(), name="logout"),
]

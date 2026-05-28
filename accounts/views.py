import re

from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.mixins import LoginRequiredMixin
from django.contrib.auth.views import LoginView
from django.shortcuts import redirect, render
from django.views import View
from rest_framework.authtoken.models import Token

from .forms import EmailLoginForm, RegisterForm

CHROME_EXTENSION_ID_RE = re.compile(r"^[a-p]{32}$")


class RegisterView(View):
    template_name = "accounts/register.html"

    def get(self, request):
        if request.user.is_authenticated:
            return redirect("/ui/")
        return render(request, self.template_name, {"form": RegisterForm()})

    def post(self, request):
        form = RegisterForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user, backend="django.contrib.auth.backends.ModelBackend")
            return redirect("/ui/")
        return render(request, self.template_name, {"form": form})


class EmailLoginView(LoginView):
    authentication_form = EmailLoginForm
    template_name = "accounts/login.html"
    redirect_authenticated_user = True


class LogoutView(View):
    def post(self, request):
        logout(request)
        return redirect("/")


class BrowserExtensionConnectView(LoginRequiredMixin, View):
    template_name = "accounts/browser_extension_connect.html"
    login_url = "/accounts/login/"

    def get(self, request):
        extension_id = request.GET.get("extension_id", "").strip()
        connect_error = ""
        token_key = None

        if extension_id and not CHROME_EXTENSION_ID_RE.fullmatch(extension_id):
            connect_error = "That extension ID does not look valid."
        elif extension_id:
            allowed_ids = settings.ADAM_BROWSER_EXTENSION_IDS
            dev_allows_any = settings.DEBUG and not allowed_ids
            if allowed_ids and extension_id not in allowed_ids:
                connect_error = "This ADAM server does not recognise that extension install."
            elif not allowed_ids and not dev_allows_any:
                connect_error = (
                    "This ADAM server has not enabled browser extension connections yet."
                )

        if not connect_error:
            token, _ = Token.objects.get_or_create(user=request.user)
            token_key = token.key

        return render(
            request,
            self.template_name,
            {
                "extension_id": extension_id,
                "token": token_key,
                "base_url": request.build_absolute_uri("/").rstrip("/"),
                "connect_error": connect_error,
                "user_email": request.user.email,
            },
        )

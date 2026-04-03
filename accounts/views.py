from django.contrib.auth import login, logout
from django.contrib.auth.views import LoginView
from django.shortcuts import redirect, render
from django.views import View

from .forms import EmailLoginForm, RegisterForm


class RegisterView(View):
    template_name = 'accounts/register.html'

    def get(self, request):
        if request.user.is_authenticated:
            return redirect('/ui/')
        return render(request, self.template_name, {'form': RegisterForm()})

    def post(self, request):
        form = RegisterForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user, backend='django.contrib.auth.backends.ModelBackend')
            return redirect('/ui/')
        return render(request, self.template_name, {'form': form})


class EmailLoginView(LoginView):
    authentication_form = EmailLoginForm
    template_name = 'accounts/login.html'
    redirect_authenticated_user = True


class LogoutView(View):
    def post(self, request):
        logout(request)
        return redirect('/')

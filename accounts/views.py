from django.shortcuts import render, redirect
from django.contrib import messages
from django.contrib.auth.forms import AuthenticationForm
from django.contrib.auth import login, logout
from django.http import HttpResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_POST
from django.views.decorators.cache import never_cache

from .forms import SignUpForm, UserProfileForm


# Create your views here.
def home_view(request):
    """Public landing page."""
    return render(request, "home.html")



def signup_view(request):

    if request.method == "POST":

        form = SignUpForm(
            request.POST,
            request.FILES
        )

        if form.is_valid():

            user = form.save()

            messages.success(
                request,
                "Account Created Successfully!"
            )

            login(request, user)

            return redirect("accounts:profile")

    else:
        form = SignUpForm()

    return render(
        request,
        "accounts/signup.html",
        {"form": form}
    )


def login_view(request):

    if request.method == "POST":

        form = AuthenticationForm(
            request,
            data=request.POST
        )

        if form.is_valid():

            user = form.get_user()

            login(request, user)

            messages.success(
                request,
                "Welcome Back!"
            )

            return redirect("accounts:profile")

    else:
        form = AuthenticationForm(request)

    return render(
        request,
        "accounts/login.html",
        {
            "form": form
        }
    )


@login_required
@never_cache
def profile_view(request):

    profile = request.user.profile

    if request.method == "POST":

        form = UserProfileForm(
            request.POST,
            request.FILES,
            instance=profile
        )

        if form.is_valid():
            form.save()
            return redirect("accounts:profile")

    else:
        form = UserProfileForm(instance=profile)

    return render(
        request,
        "accounts/profile.html",
        {
            "profile": profile,
            "form": form,
        }
    )


@login_required
def edit_profile_view(request):
    profile = request.user.profile

    if request.method == "POST":
        form = UserProfileForm(
            request.POST,
            request.FILES,
            instance=profile
        )

        if form.is_valid():
            form.save()
            return redirect("accounts:profile")

    else:
        form = UserProfileForm(instance=profile)

    return render(
        request,
        "accounts/edit_profile.html",
        {
            "profile": profile,
            "form": form,
        }
    )

@login_required
@require_POST
def logout_view(request):
    logout(request)
    return redirect("accounts:login")
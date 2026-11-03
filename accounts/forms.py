
from django import forms
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User

from .models import UserProfile


class SignUpForm(UserCreationForm):

    email = forms.EmailField(required=True)

    display_name = forms.CharField(
        max_length=100,
        required=False
    )

    avatar = forms.ImageField(
        required=False
    )

    class Meta:
        model = User
        fields = [
            "username",
            "display_name",
            "email",
            "avatar",
            "password1",
            "password2",
        ]

    def save(self, commit=True):

        user = super().save(commit=False)

        user.email = self.cleaned_data["email"]

        if commit:
            user.save()

            UserProfile.objects.update_or_create(
                user=user,
                defaults={
                    "display_name": self.cleaned_data["display_name"],
                    "avatar": self.cleaned_data["avatar"],
                }
            )

        return user


class UserProfileForm(forms.ModelForm):

    class Meta:
        model = UserProfile
        fields = ["display_name", "avatar"]
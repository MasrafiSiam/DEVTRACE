from django import forms
from django.contrib.auth import get_user_model

from .models import WorkspaceProject, Membership


User = get_user_model()
#Anonna

class ProjectForm(forms.ModelForm):
    class Meta:
        model = WorkspaceProject
        fields = ["name", "description"]

        widgets = {
            "name": forms.TextInput(
                attrs={
                    "placeholder": "e.g. DEVTRACE",
                    "maxlength": 150,
                }
            ),
            "description": forms.Textarea(
                attrs={
                    "placeholder": "What are you building?",
                    "rows": 4,
                }
            ),
        }



#Siam
class InviteUserForm(forms.Form):
    username = forms.CharField(
        max_length=150,
        label="Teammate's username",
        widget=forms.TextInput(
            attrs={
                "placeholder": "Enter their username",
                "autocomplete": "off",
            }
        ),
    )

    role = forms.ChoiceField(
        choices=[
            (Membership.Role.EDITOR, "Editor"),
            (Membership.Role.VIEWER, "Viewer"),
        ],
        initial=Membership.Role.EDITOR,
    )

    def clean_username(self):
        username = self.cleaned_data["username"].strip()

        try:
            self.recipient = User.objects.get(
                username__iexact=username
            )
        except User.DoesNotExist:
            raise forms.ValidationError(
                "No account exists with that username."
            )

        return username
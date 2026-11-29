from django import forms
from django.contrib.auth import get_user_model

from .models import WorkspaceProject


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

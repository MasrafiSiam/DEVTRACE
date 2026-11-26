from django.shortcuts import render
from django.shortcuts import render, redirect
from django.contrib.auth.decorators import login_required
from django.contrib.auth import get_user_model
from django.db import transaction
from django.contrib import messages
from .models import Membership
from .forms import ProjectForm
from django.http import HttpResponse


# Create your views here.

#--------------------------------------------Anonna-----------------------------------------------

User = get_user_model()

def is_project_owner(project, user):
    return project.owner_id == user.pk

@login_required
def create_project(request):
    if request.method == "POST":
        form = ProjectForm(request.POST)

        if form.is_valid():
            with transaction.atomic():
                project = form.save(commit=False)
                project.owner = request.user
                project.save()

                # Create an OWNER membership for the project creator.
                Membership.objects.create(
                    project=project,
                    user=request.user,
                    role=Membership.Role.OWNER,
                )

            messages.success(
                request,
                f'Project "{project.name}" created successfully.',
            )

            return redirect(
                "projects:detail",
                project_id=project.pk,
            )

    else:
        form = ProjectForm()

    return render(
        request,
        "projects/create.html",
        {"form": form},
    )


#--------------------------------------Siam-------------------------------------------
@login_required
def project_detail(request, project_id):
    return HttpResponse("Project Has been created")
from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib.auth import get_user_model
from django.db import transaction
from django.contrib import messages
from django.http import HttpResponseForbidden, HttpResponse
from django.utils import timezone
from django.views.decorators.http import require_POST

from .forms import ProjectForm, InviteUserForm
from .models import Invitation, Membership, WorkspaceProject, FileVersion

from django.db.models import Prefetch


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

#--------------------------------------Sakila-------------------------------------------

@login_required
def project_list(request):
    # Projects where the current user is a member.
    memberships = (
        Membership.objects
        .filter(user=request.user)
        .select_related("project", "project__owner")
        .order_by("-project__updated_at")
    )

    return render(
        request,
        "projects/list.html",
        {"memberships": memberships},
    )


# ------------------------------------------------------------
# CHANGE MEMBER ROLE
# ------------------------------------------------------------

@login_required
@require_POST
def change_member_role(request, project_id, user_id):
    project = get_object_or_404(
        WorkspaceProject,
        pk=project_id,
    )

    if not is_project_owner(project, request.user):
        return HttpResponseForbidden(
            "Only the project owner can change member roles."
        )

    if user_id == project.owner_id:
        messages.error(
            request,
            "The project owner's role cannot be changed.",
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    role = request.POST.get("role")

    if role not in {
        Membership.Role.EDITOR,
        Membership.Role.VIEWER,
    }:
        messages.error(
            request,
            "Invalid member role.",
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    member = get_object_or_404(
        Membership,
        project=project,
        user_id=user_id,
    )

    member.role = role

    member.save(
        update_fields=["role"],
    )

    messages.success(
        request,
        "Member role updated.",
    )

    return redirect(
        "projects:detail",
        project_id=project.pk,
    )


# ------------------------------------------------------------
# REMOVE MEMBER
# ------------------------------------------------------------

@login_required
@require_POST
def remove_member(request, project_id, user_id):
    project = get_object_or_404(
        WorkspaceProject,
        pk=project_id,
    )

    if not is_project_owner(project, request.user):
        return HttpResponseForbidden(
            "Only the project owner can remove members."
        )

    if user_id == project.owner_id:
        messages.error(
            request,
            "The project owner cannot be removed.",
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    member = get_object_or_404(
        Membership,
        project=project,
        user_id=user_id,
    )

    member.delete()

    messages.success(
        request,
        "Member removed from the project.",
    )

    return redirect(
        "projects:detail",
        project_id=project.pk,
    )
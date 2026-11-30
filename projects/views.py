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
#project detail page
@login_required
def project_detail(request, project_id):
    membership = get_object_or_404(
        Membership.objects.select_related(
            "project",
            "project__owner",
        ),
        project_id=project_id,
        user=request.user,
    )

    project = membership.project

    members = (
        Membership.objects
        .filter(project=project)
        .select_related("user")
        .order_by("joined_at")
    )

    pending_invitations = Invitation.objects.none()

    if is_project_owner(project, request.user):
        pending_invitations = (
            Invitation.objects
            .filter(
                project=project,
                status=Invitation.Status.PENDING,
            )
            .select_related("recipient", "sender")
            .order_by("-created_at")
        )

    return render(
        request,
        "projects/detail.html",
        {
            "membership": membership,
            "project": project,
            "members": members,
            "pending_invitations": pending_invitations,
            "is_owner": is_project_owner(project, request.user),
        },
    )



# INVITE MEMBER
@login_required
@require_POST
def invite_member(request, project_id):
    project = get_object_or_404(
        WorkspaceProject,
        pk=project_id,
    )

    if not is_project_owner(project, request.user):
        return HttpResponseForbidden(
            "Only the project owner can invite members."
        )

    form = InviteUserForm(request.POST)

    if not form.is_valid():
        messages.error(
            request,
            "; ".join(
                error
                for errors in form.errors.values()
                for error in errors
            ),
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    recipient = form.recipient
    role = form.cleaned_data["role"]

    if recipient.pk == request.user.pk:
        messages.error(
            request,
            "You cannot invite yourself.",
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    if Membership.objects.filter(
        project=project,
        user=recipient,
    ).exists():
        messages.error(
            request,
            f"{recipient.username} is already a project member.",
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    if Invitation.objects.filter(
        project=project,
        recipient=recipient,
        status=Invitation.Status.PENDING,
    ).exists():
        messages.error(
            request,
            "A pending invitation already exists for this user.",
        )

        return redirect(
            "projects:detail",
            project_id=project.pk,
        )

    Invitation.objects.create(
        project=project,
        sender=request.user,
        recipient=recipient,
        role=role,
        status=Invitation.Status.PENDING,
    )

    messages.success(
        request,
        f"Invitation sent to {recipient.username}.",
    )

    return redirect(
        "projects:detail",
        project_id=project.pk,
    )



# INVITATION LIST
@login_required
def invitation_list(request):
    invitations = (
        Invitation.objects
        .filter(recipient=request.user)
        .select_related("project", "project__owner", "sender")
        .order_by("-created_at")
    )

    pending_invitations = (
        invitations
        .filter(status=Invitation.Status.PENDING)
        .prefetch_related(
            Prefetch(
                "project__membership",
                queryset=(
                    Membership.objects
                    .select_related("user")
                    .order_by("joined_at")
                ),
                to_attr="collaborators",
            )
        )
    )

    past_invitations = (
        invitations
        .exclude(status=Invitation.Status.PENDING)
        .exclude(status=Invitation.Status.CANCELLED)[:10]
    )

    return render(
        request,
        "projects/invitations.html",
        {
            "pending_invitations": pending_invitations,
            "past_invitations": past_invitations,
        },
    )




# RESPOND TO INVITATION
@login_required
@require_POST
def respond_to_invitation(request, invitation_id):
    action = request.POST.get("action")

    if action not in {"accept", "reject"}:
        messages.error(
            request,
            "Invalid invitation action.",
        )

        return redirect("projects:invitations")

    with transaction.atomic():
        invitation = get_object_or_404(
            Invitation.objects.select_for_update(),
            pk=invitation_id,
            recipient=request.user,
        )

        if invitation.status != Invitation.Status.PENDING:
            messages.info(
                request,
                "This invitation is no longer pending.",
            )

            return redirect("projects:invitations")

        if action == "accept":
            Membership.objects.get_or_create(
                project=invitation.project,
                user=request.user,
                defaults={
                    "role": invitation.role,
                },
            )

            invitation.status = Invitation.Status.ACCEPTED

            messages.success(
                request,
                f"You joined {invitation.project.name}.",
            )

        else:
            invitation.status = Invitation.Status.REJECTED

            messages.info(
                request,
                "Invitation rejected.",
            )

        invitation.responded_at = timezone.now()

        invitation.save(
            update_fields=["status", "responded_at"],
        )

    if action == "accept":
        return redirect(
            "projects:detail",
            project_id=invitation.project_id,
        )

    return redirect("projects:invitations")



# CANCEL INVITATION
@login_required
@require_POST
def cancel_invitation(request, invitation_id):
    invitation = get_object_or_404(
        Invitation.objects.select_related("project"),
        pk=invitation_id,
    )

    if not is_project_owner(invitation.project, request.user):
        return HttpResponseForbidden(
            "Only the project owner can cancel invitations."
        )

    if invitation.status == Invitation.Status.PENDING:
        invitation.status = Invitation.Status.CANCELLED
        invitation.responded_at = timezone.now()

        invitation.save(
            update_fields=["status", "responded_at"],
        )

        messages.success(
            request,
            "Invitation cancelled.",
        )

    return redirect(
        "projects:detail",
        project_id=invitation.project_id,
    )



#--------------------------------------Sakila-------------------------------------------
#show Invite list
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



# CHANGE MEMBER ROLE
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



# REMOVE MEMBER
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
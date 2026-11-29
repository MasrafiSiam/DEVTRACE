
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_GET

from projects.models import WorkspaceProject, Membership
from .models import ChatMessage


@login_required
@require_GET
def chat_history(request, project_id):

    # Verify project membership
    membership_exists = Membership.objects.filter(
        project_id=project_id,
        user=request.user,
    ).exists()

    if not membership_exists:
        return JsonResponse(
            {"error": "You do not have access to this project."},
            status=403,
        )

    project = get_object_or_404(
        WorkspaceProject,
        pk=project_id,
    )

    # Retrieve the latest 50 messages
    messages = (
        ChatMessage.objects
        .filter(project=project)
        .select_related("sender")
        .order_by("-created_at")[:50]
    )

    # Reverse them so the oldest appears first
    messages = reversed(list(messages))

    data = [
        {
            "id": message.id,
            "user": message.sender.get_username(),
            "message": message.content,
            "timestamp": message.created_at.isoformat(),
        }
        for message in messages
    ]

    return JsonResponse({
        "messages": data,
    })

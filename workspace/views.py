
import base64
import json
import logging

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.views.decorators.http import require_POST

from pycrdt import Doc, Text

from .ai_service import AIServiceError, generate_code_assistance
from projects.models import WorkspaceProject, ProjectFile, Membership


logger = logging.getLogger(__name__)


# PROJECT ACCESS

def get_project(project_id, user):
    return get_object_or_404(
        WorkspaceProject.objects.filter(
            Q(owner=user) | Q(membership__user=user)
        ).distinct(),
        pk=project_id,
    )


def user_can_edit_project(project, user):
    if project.owner_id == user.id:
        return True

    return Membership.objects.filter(
        project_id=project.id,
        user_id=user.id,
        role__in=(
            Membership.Role.OWNER,
            Membership.Role.EDITOR,
        ),
    ).exists()


# EDITOR PAGE

def editor(request, project_id):
    project = get_project(project_id, request.user)

    files = project.files.all()

    selected_id = request.GET.get("file")

    if selected_id:
        selected_file = files.filter(pk=selected_id).first()
    else:
        selected_file = None

    if selected_file is None:
        selected_file = files.first()

    return render(
        request,
        "workspace/editor.html",
        {
            "project": project,
            "files": files,
            "selected_file": selected_file,
            "can_edit": user_can_edit_project(
                project,
                request.user,
            ),
        },
    )


# FILE PATH VALIDATION

def valid_file_path(path):
    if not isinstance(path, str):
        return None

    path = path.strip().replace("\\", "/")

    if (
        not path
        or len(path) > 255
        or path.startswith("/")
        or "\x00" in path
        or any(ord(char) < 32 for char in path)
        or (len(path) >= 2 and path[1] == ":")
    ):
        return None

    if any(part in ("", ".", "..") for part in path.split("/")):
        return None

    return path


# CREATE FILE

@require_POST
def create_file(request, project_id):
    project = get_project(project_id, request.user)

    if not user_can_edit_project(project, request.user):
        return JsonResponse(
            {"error": "You do not have permission to create files."},
            status=403,
        )

    path = valid_file_path(request.POST.get("path", ""))

    if not path:
        return JsonResponse(
            {"error": "Enter a valid file path."},
            status=400,
        )

    try:
        file = ProjectFile.objects.create(
            project=project,
            path=path,
            content="",
        )

    except IntegrityError:
        return JsonResponse(
            {"error": "A file with that path already exists."},
            status=409,
        )

    editor_url = reverse(
        "workspace:editor",
        kwargs={"project_id": project.id},
    )

    return JsonResponse({
        "success": True,
        "file": {
            "id": file.id,
            "path": file.path,
            "content": file.content,
        },
        "url": f"{editor_url}?file={file.id}",
    })


# SAVE FILE

@require_POST
def save_file(request, file_id, project_id):
    project = get_project(project_id, request.user)

    if not user_can_edit_project(project, request.user):
        return JsonResponse(
            {"error": "You do not have permission to save files."},
            status=403,
        )

    file = get_object_or_404(
        ProjectFile,
        pk=file_id,
        project=project,
    )

    # Parse JSON.
    try:
        payload = json.loads(request.body)

    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"error": "Invalid JSON request."},
            status=400,
        )

    if not isinstance(payload, dict):
        return JsonResponse(
            {"error": "Expected a JSON object."},
            status=400,
        )

    content = payload.get("content")
    encoded_state = payload.get("collab_state")

    # Validate text.
    if not isinstance(content, str):
        return JsonResponse(
            {"error": "File content must be text."},
            status=400,
        )

    if len(content) > 1_000_000:
        return JsonResponse(
            {"error": "File is too large."},
            status=413,
        )

    # Validate encoded Yjs state.
    if not isinstance(encoded_state, str):
        return JsonResponse(
            {"error": "Missing collaborative document state."},
            status=400,
        )

    try:
        state_bytes = base64.b64decode(
            encoded_state,
            validate=True,
        )

    except (ValueError, TypeError):
        return JsonResponse(
            {"error": "Invalid collaborative document state."},
            status=400,
        )

    # Prevent excessively large state uploads.
    if len(state_bytes) > 5 * 1024 * 1024:
        return JsonResponse(
            {"error": "Collaborative document state is too large."},
            status=413,
        )

    # Validate the Yjs update using pycrdt.
    try:
        validation_doc = Doc()
        validation_doc.apply_update(state_bytes)

        shared_text = validation_doc.get(
            "monaco",
            type=Text,
        ).to_py() or ""

    except Exception:
        logger.warning(
            "Invalid Yjs document state received for file %s.",
            file_id,
        )

        return JsonResponse(
            {"error": "Could not validate collaborative document state."},
            status=400,
        )

    # Ensure the ordinary file content and Yjs state agree.
    if shared_text != content:
        return JsonResponse(
            {
                "error": (
                    "The file content does not match the "
                    "collaborative document state. Try saving again."
                )
            },
            status=409,
        )

    # Persist both representations together.
    with transaction.atomic():
        file.content = content
        file.collab_state = state_bytes
        file.updated_by = request.user

        file.save(
            update_fields=[
                "content",
                "collab_state",
                "updated_by",
                "updated_at",
            ]
        )

    return JsonResponse({
        "success": True,
        "message": "File and collaborative state saved.",
        "updated_at": file.updated_at.isoformat(),
    })


# AI ASSISTANT

@require_POST
def ai_assistant(request, file_id, project_id):
    project = get_project(project_id, request.user)

    file = get_object_or_404(
        ProjectFile,
        pk=file_id,
        project=project,
    )

    try:
        payload = json.loads(request.body)

    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"error": "Invalid JSON request."},
            status=400,
        )

    if not isinstance(payload, dict):
        return JsonResponse(
            {"error": "Expected a JSON object."},
            status=400,
        )

    action = payload.get("action")
    code = payload.get("code")
    prompt = payload.get("prompt", "")

    if action not in {"review", "suggest"}:
        return JsonResponse(
            {"error": "Action must be 'review' or 'suggest'."},
            status=400,
        )

    if not isinstance(code, str):
        return JsonResponse(
            {"error": "Code must be text."},
            status=400,
        )

    if len(code) > 20_000:
        return JsonResponse(
            {"error": "Code must be 20,000 characters or fewer."},
            status=413,
        )

    if not isinstance(prompt, str):
        return JsonResponse(
            {"error": "Prompt must be text."},
            status=400,
        )

    if len(prompt) > 2_000:
        return JsonResponse(
            {"error": "Prompt must be 2,000 characters or fewer."},
            status=400,
        )

    if action == "suggest" and not prompt.strip():
        return JsonResponse(
            {"error": "Enter instructions for the code suggestion."},
            status=400,
        )

    try:
        result = generate_code_assistance(
            action=action,
            code=code,
            prompt=prompt.strip(),
            file_path=file.path,
        )

        return JsonResponse({
            "success": True,
            **result,
        })

    except AIServiceError as exc:
        logger.warning(
            "AI assistant request failed: %s",
            exc,
        )

        return JsonResponse(
            {"error": str(exc)},
            status=503 if "temporarily overloaded" in str(exc) else 502,
        )


# DELETE FILE

@require_POST
def delete_file(request, file_id, project_id):
    project = get_project(project_id, request.user)

    if not user_can_edit_project(project, request.user):
        return JsonResponse(
            {"error": "You do not have permission to delete files."},
            status=403,
        )

    file = get_object_or_404(
        ProjectFile,
        pk=file_id,
        project=project,
    )

    file_path = file.path
    file.delete()

    return JsonResponse({
        "success": True,
        "message": f"{file_path} deleted successfully.",
    })

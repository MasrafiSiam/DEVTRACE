import json
import logging

from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.views.decorators.http import require_POST

from .ai_service import AIServiceError, generate_code_assistance
from projects.models import WorkspaceProject, ProjectFile


logger = logging.getLogger(__name__)


def get_default_project():
    project = WorkspaceProject.objects.first()

    if project is None:
        with transaction.atomic():
            project = WorkspaceProject.objects.create(
                name="My Workspace"
            )
            ProjectFile.objects.create(
                project=project,
                path="main.py",
                content="# Start writing your code here.\n",
            )

    return project


def editor(request):
    project = get_default_project()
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
        },
    )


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


@require_POST
def create_file(request):
    project = get_default_project()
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

    return JsonResponse({
        "success": True,
        "file": {
            "id": file.id,
            "path": file.path,
            "content": file.content,
        },
        "url": f"{reverse('workspace:editor')}?file={file.id}",
    })


@require_POST
def save_file(request, file_id):
    project = get_default_project()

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

    content = payload.get("content")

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

    file.content = content
    file.save(update_fields=["content", "updated_at"])

    return JsonResponse({
        "success": True,
        "message": "File saved.",
        "updated_at": file.updated_at.isoformat(),
    })


@require_POST
def ai_assistant(request, file_id):
    project = get_default_project()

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
        logger.warning("AI assistant request failed: %s", exc)

        return JsonResponse(
            {"error": str(exc)},
            status=503 if "temporarily overloaded" in str(exc) else 502,
        )


@require_POST
def delete_file(request, file_id):
    project = get_default_project()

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

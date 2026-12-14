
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
from projects.models import (
    FileVersion,
    Membership,
    ProjectFile,
    WorkspaceProject,
)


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


def get_user_role(project, user):
    if project.owner_id == user.id:
        return "owner"

    membership = Membership.objects.filter(
        project_id=project.id,
        user_id=user.id,
    ).first()

    if membership and membership.role == Membership.Role.EDITOR:
        return "editor"

    if membership and membership.role == Membership.Role.OWNER:
        return "owner"

    return "viewer"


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
            "user_role": get_user_role(project, request.user),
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


# COMMIT FILE
#
# Committing is the ONLY thing that writes a file to the database.
# Everyone sees live edits through the collaborative (Yjs) document, but
# nothing is stored until somebody commits it with a message. Every commit
# also keeps the previous content as a FileVersion so it can be restored.

MAX_COMMIT_MESSAGE_LENGTH = 255
MAX_FILE_CHARACTERS = 1_000_000
HISTORY_LIMIT = 100


def parse_json_body(request):
    try:
        payload = json.loads(request.body)

    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, JsonResponse(
            {"error": "Invalid JSON request."},
            status=400,
        )

    if not isinstance(payload, dict):
        return None, JsonResponse(
            {"error": "Expected a JSON object."},
            status=400,
        )

    return payload, None


def serialize_version(version):
    author = version.author

    return {
        "id": version.id,
        "message": version.message or "(no message)",
        "author": author.username if author else "Unknown",
        "created_at": version.created_at.isoformat(),
        "size": len(version.content),
    }


@require_POST
def commit_file(request, file_id, project_id):
    project = get_project(project_id, request.user)

    if not user_can_edit_project(project, request.user):
        return JsonResponse(
            {"error": "You do not have permission to commit changes."},
            status=403,
        )

    payload, error = parse_json_body(request)

    if error:
        return error

    content = payload.get("content")
    encoded_state = payload.get("collab_state")
    message = payload.get("message")

    # Validate the commit message.
    if not isinstance(message, str) or not message.strip():
        return JsonResponse(
            {"error": "Write a commit message first."},
            status=400,
        )

    message = " ".join(message.split())

    if len(message) > MAX_COMMIT_MESSAGE_LENGTH:
        return JsonResponse(
            {
                "error": (
                    "Commit message is too long "
                    f"(max {MAX_COMMIT_MESSAGE_LENGTH} characters)."
                )
            },
            status=400,
        )

    # Validate text.
    if not isinstance(content, str):
        return JsonResponse(
            {"error": "File content must be text."},
            status=400,
        )

    if len(content) > MAX_FILE_CHARACTERS:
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
                    "collaborative document state. Try committing again."
                )
            },
            status=409,
        )

    with transaction.atomic():
        # Lock the row so two simultaneous commits cannot interleave.
        file = get_object_or_404(
            ProjectFile.objects.select_for_update(),
            pk=file_id,
            project=project,
        )

        if content == file.content:
            return JsonResponse(
                {"error": "There are no changes to commit."},
                status=409,
            )

        # Files that existed before version history was introduced get a
        # baseline, so the content from before the first commit is kept.
        if file.content and not file.versions.exists():
            FileVersion.objects.create(
                file=file,
                author=file.updated_by,
                content=file.content,
                message="Initial version (before first commit)",
            )

        version = FileVersion.objects.create(
            file=file,
            author=request.user,
            content=content,
            message=message,
        )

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
        "message": "Changes committed.",
        "version": serialize_version(version),
        "updated_at": file.updated_at.isoformat(),
    })


# FILE HISTORY

def file_history(request, file_id, project_id):
    project = get_project(project_id, request.user)

    file = get_object_or_404(
        ProjectFile,
        pk=file_id,
        project=project,
    )

    versions = list(
        file.versions.select_related("author")[:HISTORY_LIMIT]
    )

    return JsonResponse({
        "versions": [serialize_version(v) for v in versions],
        "has_more": file.versions.count() > HISTORY_LIMIT,
    })


def version_detail(request, file_id, version_id, project_id):
    project = get_project(project_id, request.user)

    version = get_object_or_404(
        FileVersion.objects.select_related("author"),
        pk=version_id,
        file_id=file_id,
        file__project=project,
    )

    data = serialize_version(version)
    data["content"] = version.content

    return JsonResponse(data)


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

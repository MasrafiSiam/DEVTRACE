from django.urls import path
from . import views

app_name = "workspace"

urlpatterns = [
    path("project/<int:project_id>/editor", views.editor, name="editor"),
    path("projects/<int:project_id>/files/create/", views.create_file, name="create_file"),
    path(
        "projects/<int:project_id>/files/<int:file_id>/save/",
        views.save_file,
        name="save_file",
    ),
    path(
        "projects/<int:project_id>/files/<int:file_id>/ai/",
        views.ai_assistant,
        name="ai_assistant",
    ),
    path(
    "projects/<int:project_id>/files/<int:file_id>/delete/",
    views.delete_file,
    name="delete_file",
    ),
]


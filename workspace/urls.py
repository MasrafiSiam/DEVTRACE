from django.urls import path
from . import views

app_name = "workspace"

urlpatterns = [
    path("", views.editor, name="editor"),
    path("files/create/", views.create_file, name="create_file"),
    path(
        "files/<int:file_id>/save/",
        views.save_file,
        name="save_file",
    ),
    path(
        "files/<int:file_id>/ai/",
        views.ai_assistant,
        name="ai_assistant",
    ),
    path(
    "files/<int:file_id>/delete/",
    views.delete_file,
    name="delete_file",
    ),
]

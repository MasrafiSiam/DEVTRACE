
from django.urls import path

from . import views

app_name = "messaging"

urlpatterns = [
    path(
        "projects/<int:project_id>/chat/history/",
        views.chat_history,
        name="chat_history",
    ),
]

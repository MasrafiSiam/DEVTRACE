
from django.urls import path

from messaging.consumers import ChatConsumer
from collaboration.consumers import ProjectFileConsumer


websocket_urlpatterns = [

    # Skai
    path(
        "ws/projects/<int:project_id>/chat/",
        ChatConsumer.as_asgi(),
    ),

    # Collaborative project files.
    path(
        "ws/collaboration/files/<int:file_id>/",
        ProjectFileConsumer.as_asgi(),
    ),
]

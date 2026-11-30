from django.urls import path, re_path

from messaging.consumers import ChatConsumer



#----Routes--------------
websocket_urlpatterns = [
    #Saki - Project team chat
    path(
        "ws/projects/<int:project_id>/chat/",
        ChatConsumer.as_asgi(),
    ),
]

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from projects.models import WorkspaceProject, Membership
from .models import ChatMessage


class ChatConsumer(AsyncJsonWebsocketConsumer):

    async def connect(self):
        self.user = self.scope.get("user")
        self.project_id = self.scope["url_route"]["kwargs"]["project_id"]

        # Authentication check
        if self.user is None or not self.user.is_authenticated:
            await self.close()
            return

        # Membership check
        if not await self.is_project_member():
            await self.close()
            return

        self.group_name = f"project_{self.project_id}_chat"

        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name,
        )

        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name,
            )

    async def receive_json(self, content, **kwargs):
        message = content.get("message")

        if not isinstance(message, str):
            await self.send_json({
                "type": "error",
                "message": "Invalid message.",
            })
            return

        message = message.strip()

        if not message:
            return

        if len(message) > 2000:
            await self.send_json({
                "type": "error",
                "message": "Message cannot exceed 2000 characters.",
            })
            return

        # Save message before broadcasting
        saved_message = await self.save_message(message)

        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "chat_message",
                "id": saved_message["id"],
                "user": saved_message["user"],
                "message": saved_message["message"],
                "timestamp": saved_message["timestamp"],
            },
        )

    async def chat_message(self, event):
        await self.send_json({
            "type": "chat.message",
            "id": event["id"],
            "user": event["user"],
            "message": event["message"],
            "timestamp": event["timestamp"],
        })

    @database_sync_to_async
    def is_project_member(self):
        return Membership.objects.filter(
            project_id=self.project_id,
            user_id=self.user.pk,
        ).exists()

    @database_sync_to_async
    def save_message(self, message):
        chat_message = ChatMessage.objects.create(
            project_id=self.project_id,
            sender=self.user,
            content=message,
        )

        return {
            "id": chat_message.pk,
            "user": self.user.get_username(),
            "message": chat_message.content,
            "timestamp": chat_message.created_at.isoformat(),
        }


from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from .models import Invitation


class NotificationConsumer(AsyncJsonWebsocketConsumer):

    async def connect(self):
        user = self.scope.get("user")

        # Only authenticated users can connect.
        if user is None or not user.is_authenticated:
            await self.close()
            return

        # Each user gets a private notification group.
        self.group_name = f"user_{user.pk}_notifications"

        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name
        )

        await self.accept()

        # Send current pending invitation count.
        await self.send_json({
            "type": "invitation.count",
            "count": await self.pending_count(user.pk),
            "message": "",
        })

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name,
            )

    async def invitation_update(self, event):
        await self.send_json({
            "type": "invitation.update",
            "count": event["count"],
            "message": event.get("message", ""),
        })

    @database_sync_to_async
    def pending_count(self, user_id):
        return Invitation.objects.filter(
            recipient_id=user_id,
            status=Invitation.Status.PENDING,
        ).count()

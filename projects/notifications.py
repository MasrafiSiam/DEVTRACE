
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

from .models import Invitation

logger = logging.getLogger(__name__)


def push_invitation_update(user_id, message=""):

    channel_layer = get_channel_layer()

    if channel_layer is None:
        return

    count = Invitation.objects.filter(
        recipient_id=user_id,
        status=Invitation.Status.PENDING,
    ).count()

    try:
        async_to_sync(channel_layer.group_send)(
            f"user_{user_id}_notifications",
            {
                "type": "invitation.update",
                "count": count,
                "message": message,
            },
        )

    except Exception:
        logger.exception(
            "Could not push invitation notification"
        )

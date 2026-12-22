
from django.db import transaction
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import Invitation
from .notifications import push_invitation_update


@receiver(post_save, sender=Invitation)
def invitation_saved(sender, instance, created, **kwargs):

    recipient_id = instance.recipient_id

    message = ""

    if created:
        message = (
            f"@{instance.sender.username} invited you to "
            f"{instance.project.name}"
        )

    transaction.on_commit(
        lambda: push_invitation_update(
            recipient_id,
            message
        )
    )


@receiver(post_delete, sender=Invitation)
def invitation_deleted(sender, instance, **kwargs):

    recipient_id = instance.recipient_id

    transaction.on_commit(
        lambda: push_invitation_update(recipient_id)
    )

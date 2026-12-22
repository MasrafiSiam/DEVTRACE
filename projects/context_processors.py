
from .models import Invitation


def invitation_notifications(request):

    user = getattr(request, "user", None)

    if user is None or not user.is_authenticated:
        return {}

    count = Invitation.objects.filter(
        recipient=user,
        status=Invitation.Status.PENDING,
    ).count()

    return {
        "pending_invitation_count": count
    }

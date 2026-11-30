from django.db import models
from django.conf import settings
from django.db.models import Q

# Create your models here.
#Anonna
class WorkspaceProject(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_projects"
    )

    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def _str_(self):
        return self.name


class ProjectFile(models.Model):
    project = models.ForeignKey(
        WorkspaceProject,
        on_delete=models.CASCADE,
        related_name="files",
    )

    path = models.CharField(max_length=500)
    content = models.TextField(blank=True, default="")

    # Stores the serialized Yjs collaboration state
    collab_state = models.BinaryField(
        null=True,
        blank=True,
    )

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_project_files",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["project", "path"],
                name="unique_project_file_path",
            )
        ]

    def __str__(self):
        return f"{self.project.name}/{self.path}"


#Siam
class Membership(models.Model):
    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        EDITOR = "editor", "Editor"
        VIEWER = "viewer", "Viewer"

    project = models.ForeignKey(
        WorkspaceProject,
        on_delete=models.CASCADE,
        related_name="membership"
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="project_membership"
    )

    role = models.CharField(
        max_length=10, 
        choices=Role.choices,
        default=Role.EDITOR
    )

    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["project", "user"],
                name = "unique_project_member"
            )
        ]

    def __str__(self):
        return f"{self.user} - {self.project} ({self.role})"


#-------------------------------------------------
class Invitation(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        WorkspaceProject,
        on_delete=models.CASCADE,
        related_name="invitations"
    )

    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_invitations"
    )

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_invitations",
    )

    
    role = models.CharField(
        max_length=10,
        choices=[
            ("editor", "Editor"),
            ("viewer", "Viewer"),
        ],
        default="editor",
    )

    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=~Q(sender=models.F("recipient")),
                name="invitation_not_to_self"
            )
        ]

    def __str__(self):
        return f"{self.sender} -> {self.recipient}"



class FileVersion(models.Model):
    file = models.ForeignKey(
        ProjectFile,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="authored_file_versions",
    )
    content = models.TextField()
    message = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.file.path} - {self.created_at}"
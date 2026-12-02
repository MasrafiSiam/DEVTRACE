from django.db import models
from django.conf import settings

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

    def __str__(self):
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

    
from django.db import models

# Create your models here.
class WorkspaceProject(models.Model):
    name = models.CharField(max_length=100)
    created_at=models.DateTimeField(auto_now_add=True)
    updated_at=models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.name


class ProjectFile(models.Model):
    project = models.ForeignKey(
        WorkspaceProject,
        on_delete=models.CASCADE,
        related_name="files"
    )

    path=models.CharField(max_length=300)
    content=models.TextField(blank=True, default="")
    created_at=models.DateTimeField(auto_now_add=True)
    updated_at=models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["path"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "path"],
                name="unique_file_path_per_project"
            )
        ]

        def __str__(self):
            return f"({self.project.name}/{self.path})"
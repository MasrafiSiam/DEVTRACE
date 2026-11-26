from django.urls import path

from . import views

app_name = "projects"

urlpatterns = [
    path("create/", views.create_project, name="create"),
    path("<int:project_id>/", views.project_detail, name="detail")
]
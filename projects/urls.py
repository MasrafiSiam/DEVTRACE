from django.urls import path

from . import views

app_name = "projects"

urlpatterns = [
    path("create/", views.create_project, name="create"),
    path("<int:project_id>/", views.project_detail, name="detail"),
    #---------------------------Sakila--------------------------------

    path("", views.project_list, name="list"),
    path(
        "<int:project_id>/members/<int:user_id>/role/",
        views.change_member_role,
        name="change_member_role",
    ),
    path(
        "<int:project_id>/members/<int:user_id>/remove/",
        views.remove_member,
        name="remove_member",
    ),
    
]
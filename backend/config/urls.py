from django.contrib import admin
from django.urls import path
from django.views.generic import RedirectView

from tasks import views

urlpatterns = [
    path('', RedirectView.as_view(url='http://127.0.0.1:5173/')),
    path('admin/', admin.site.urls),
    path('api/session/', views.session_info),
    path('api/login/', views.login_view),
    path('api/register/', views.register),
    path('api/logout/', views.logout_view),
    path('api/tasks/', views.task_list),
    path('api/tasks/add/', views.save_task),
    path('api/tasks/<int:task_id>/', views.save_task),
    path('api/draft/', views.draft_detail),
    path('api/draft/add/<int:task_id>/', views.add_to_draft),
    path('api/draft/<int:item_id>/', views.draft_item),
    path('api/plans/', views.create_plan),
    path('api/plans/my/', views.my_plans),
    path('api/plans/manage/', views.manage_plans),
    path('api/plans/<int:plan_id>/', views.update_plan),
    path('api/plans/<int:plan_id>/cancel/', views.cancel_plan),
]

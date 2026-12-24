from django import forms
from django.contrib import admin

from .models import Category, Plan, PlanItem, Project, TaskTemplate, Team


admin.site.site_header = 'Менеджер задач'
admin.site.site_title = 'Менеджер задач'


@admin.register(Team, Category, Project)
class DirectoryAdmin(admin.ModelAdmin):
    list_display = ('name',)
    ordering = ('name',)
    search_fields = ('name',)


@admin.register(TaskTemplate)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('code', 'title', 'team', 'priority', 'minutes', 'available')
    list_filter = ('category', 'priority')
    search_fields = ('code', 'title', 'team__name')


class PlanItemInline(admin.TabularInline):
    model = PlanItem
    fields = ('task', 'title', 'quantity', 'minutes')
    readonly_fields = fields
    extra = 0
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


class PlanAdminForm(forms.ModelForm):
    class Meta:
        model = Plan
        fields = '__all__'

    def clean_status(self):
        status = self.cleaned_data['status']
        error = self.instance.status_change_error(status)
        if error:
            raise forms.ValidationError(error)
        return status


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    form = PlanAdminForm
    fields = ('user', 'date', 'due_date', 'status')
    list_display = ('__str__', 'user', 'date', 'due_date', 'status')
    list_filter = ('status',)
    ordering = ('-id',)
    inlines = [PlanItemInline]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) or request.user.has_perm('tasks.change_plan_status')

    def get_readonly_fields(self, request, obj=None):
        if request.user.has_perm('tasks.change_plan'):
            return ()
        return ('user', 'date', 'due_date')

    def save_model(self, request, obj, form, change):
        if change and obj.status == Plan.Status.CANCELLED:
            obj.cancel()
        super().save_model(request, obj, form, change)

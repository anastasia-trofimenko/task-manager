import json
import re

from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Q
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, renderer_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response

from .models import Category, Draft, DraftItem, Plan, PlanItem, Project, TaskTemplate, Team
from .serializers import PlanSerializer, TaskSerializer


@require_GET
def session_info(request):
    user = request.user
    return JsonResponse({
        'username': user.get_username(),
        'isStaff': user.is_staff,
        'canAddTasks': user.is_staff and user.has_perm('tasks.add_tasktemplate'),
        'canEditTasks': user.is_staff and user.has_perm('tasks.change_tasktemplate'),
        'canViewPlans': user.is_staff and user.has_perms(['tasks.view_plan', 'tasks.view_planitem']),
        'canEditPlans': user.is_staff and user.has_perm('tasks.change_plan'),
        'canChangeStatus': user.is_staff and user.has_perm('tasks.change_plan_status'),
        'csrfToken': get_token(request),
        'today': timezone.localdate().isoformat(),
    })


def form_data(request):
    try:
        data = json.loads(request.body)
    except ValueError:
        return {}
    if not isinstance(data, dict) or not all(isinstance(value, str) for value in data.values()):
        return {}
    return data


@require_POST
def login_view(request):
    form = AuthenticationForm(request, data=form_data(request))
    if not form.is_valid():
        return JsonResponse({'detail': 'Неверный логин или пароль.'}, status=400)
    login(request, form.get_user())
    return JsonResponse({'username': request.user.get_username()})


@require_POST
def register(request):
    if request.user.is_authenticated:
        return JsonResponse({'detail': 'Вы уже вошли в аккаунт.'}, status=400)
    form = UserCreationForm(data=form_data(request))
    if not form.is_valid():
        return JsonResponse({'detail': next(iter(form.errors.values()))[0]}, status=400)
    if form.cleaned_data['username'].casefold() in ('admin', 'manager'):
        return JsonResponse({'detail': 'Этот логин занят.'}, status=400)
    user = form.save()
    login(request, user)
    return JsonResponse({'username': user.get_username()}, status=201)


@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({'username': ''})


class IsMember(IsAuthenticated):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and not request.user.is_staff


def draft_items(user):
    return DraftItem.objects.filter(draft__user=user).select_related('task').order_by('id')


def draft_data(positions):
    items = []
    for item in positions:
        items.append({
            'id': item.pk, 'task_id': item.task_id, 'title': item.task.title,
            'minutes': item.task.minutes, 'quantity': item.quantity,
            'available': item.task.available,
            'amount': item.task.minutes * item.quantity,
        })
    return {'items': items, 'total': sum(item['amount'] for item in items)}


def capacity_error(task):
    return Response({'detail': f'Недостаточно назначений: «{task.title}» — доступно {task.available}.'}, status=400)


@api_view(['GET'])
@renderer_classes([JSONRenderer])
@permission_classes([AllowAny])
def task_list(request):
    search = request.query_params.get('search', '').strip()
    category = request.query_params.get('category', '')
    priority = request.query_params.get('priority', '')
    ordering = request.query_params.get('ordering', 'title')
    if ordering not in ('title', '-title', 'minutes', '-minutes'):
        return Response({'detail': 'Неизвестная сортировка.'}, status=400)
    tasks = TaskTemplate.objects.select_related('team', 'category', 'project')
    if search:
        # SQLite's LIKE does not handle case-insensitive Cyrillic reliably.
        pattern = re.escape(search)
        tasks = tasks.filter(Q(title__iregex=pattern) | Q(team__name__iregex=pattern) | Q(code__iregex=pattern))
    if category:
        tasks = tasks.filter(category__name=category)
    if priority:
        tasks = tasks.filter(priority=priority)
    return Response({
        'tasks': TaskSerializer(tasks.order_by(ordering, 'id'), many=True).data,
        'teams': list(Team.objects.order_by('name').values_list('name', flat=True)),
        'categories': list(Category.objects.order_by('name').values_list('name', flat=True)),
        'projects': list(Project.objects.order_by('name').values_list('name', flat=True)),
        'priorities': TaskTemplate.Priority.values,
    })


@api_view(['POST'])
@renderer_classes([JSONRenderer])
@permission_classes([IsAdminUser])
@transaction.atomic
def save_task(request, task_id=None):
    permission = 'tasks.change_tasktemplate' if task_id is not None else 'tasks.add_tasktemplate'
    if not request.user.has_perm(permission):
        raise PermissionDenied
    task = get_object_or_404(TaskTemplate, pk=task_id) if task_id is not None else None
    form = TaskSerializer(task, data=request.data)
    form.is_valid(raise_exception=True)
    form.save()
    return Response(form.data, status=200 if task else 201)


@api_view(['GET'])
@renderer_classes([JSONRenderer])
@permission_classes([IsMember])
def draft_detail(request):
    return Response(draft_data(draft_items(request.user)))


@api_view(['POST'])
@renderer_classes([JSONRenderer])
@permission_classes([IsMember])
@transaction.atomic
def add_to_draft(request, task_id):
    task = get_object_or_404(TaskTemplate, pk=task_id)
    item = draft_items(request.user).filter(task=task).first()
    quantity = item.quantity + 1 if item else 1
    if quantity > task.available:
        return capacity_error(task)
    if item:
        item.quantity = quantity
        item.save(update_fields=['quantity'])
    else:
        draft, _ = Draft.objects.get_or_create(user=request.user)
        DraftItem.objects.create(draft=draft, task=task)
    return Response(draft_data(draft_items(request.user)))


@api_view(['PATCH', 'DELETE'])
@renderer_classes([JSONRenderer])
@permission_classes([IsMember])
@transaction.atomic
def draft_item(request, item_id):
    item = get_object_or_404(draft_items(request.user), pk=item_id)
    if request.method == 'DELETE':
        item.delete()
    else:
        quantity = request.data.get('quantity') if isinstance(request.data, dict) else None
        if type(quantity) is not int or not 1 <= quantity <= 1000000:
            return Response({'detail': 'Укажите целое количество от 1.'}, status=400)
        if quantity > item.task.available and quantity >= item.quantity:
            return capacity_error(item.task)
        item.quantity = quantity
        item.save(update_fields=['quantity'])
    return Response(draft_data(draft_items(request.user)))


@api_view(['POST'])
@renderer_classes([JSONRenderer])
@permission_classes([IsMember])
@transaction.atomic
def create_plan(request):
    if not isinstance(request.data, dict):
        return Response({'detail': 'Укажите срок плана.'}, status=400)
    due = serializers.DateField().run_validation(request.data.get('due_date'))
    today = timezone.localdate()
    if due < today:
        return Response({'detail': 'Срок не может быть в прошлом.'}, status=400)
    items = list(draft_items(request.user))
    if not items:
        return Response({'detail': 'Черновик пуст. Добавьте задачи.'}, status=400)
    for item in items:
        if item.quantity > item.task.available:
            return capacity_error(item.task)
    plan = Plan.objects.create(user=request.user, date=today, due_date=due)
    for item in items:
        task = item.task
        PlanItem.objects.create(plan=plan, task=task, title=task.title, quantity=item.quantity, minutes=task.minutes)
        task.available -= item.quantity
        task.save(update_fields=['available'])
    draft_items(request.user).delete()
    return Response({'plan_id': plan.pk}, status=201)


def plan_queryset():
    return Plan.objects.select_related('user').prefetch_related('items').order_by('-id')


@api_view(['GET'])
@renderer_classes([JSONRenderer])
@permission_classes([IsMember])
def my_plans(request):
    return Response({'plans': PlanSerializer(plan_queryset().filter(user=request.user), many=True).data,
                     'statuses': Plan.Status.values})


@api_view(['POST'])
@renderer_classes([JSONRenderer])
@permission_classes([IsMember])
@transaction.atomic
def cancel_plan(request, plan_id):
    plan = get_object_or_404(Plan, pk=plan_id, user=request.user)
    if not plan.cancel():
        return Response({'detail': 'Отменить можно только новый план.'}, status=400)
    return Response(PlanSerializer(plan).data)


@api_view(['GET'])
@renderer_classes([JSONRenderer])
@permission_classes([IsAdminUser])
def manage_plans(request):
    if not request.user.has_perms(['tasks.view_plan', 'tasks.view_planitem']):
        raise PermissionDenied
    users = User.objects.filter(is_staff=False).order_by('username').values('id', 'username') if request.user.has_perm('tasks.change_plan') else []
    return Response({'plans': PlanSerializer(plan_queryset(), many=True).data,
                     'statuses': Plan.Status.values, 'users': list(users)})


@api_view(['PATCH'])
@renderer_classes([JSONRenderer])
@permission_classes([IsAdminUser])
@transaction.atomic
def update_plan(request, plan_id):
    if not request.user.has_perms(['tasks.view_plan', 'tasks.view_planitem']):
        raise PermissionDenied
    if not isinstance(request.data, dict) or not request.data:
        return Response({'detail': 'Некорректные данные.'}, status=400)
    if not request.user.has_perm('tasks.change_plan'):
        if not request.user.has_perm('tasks.change_plan_status') or set(request.data) != {'status'}:
            raise PermissionDenied
    if not set(request.data).issubset({'status', 'user', 'date', 'due_date'}):
        return Response({'detail': 'Нельзя менять состав плана.'}, status=400)
    plan = get_object_or_404(Plan, pk=plan_id)
    form = PlanSerializer(plan, data=request.data, partial=True)
    form.is_valid(raise_exception=True)
    if form.validated_data.get('status') == Plan.Status.CANCELLED and plan.status != Plan.Status.CANCELLED:
        if not plan.cancel():
            return Response({'detail': 'Отменить можно только новый план.'}, status=400)
    form.save()
    return Response(form.data)

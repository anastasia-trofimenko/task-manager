from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models, transaction
from django.utils import timezone


class Team(models.Model):
    name = models.CharField('Название', max_length=150, unique=True)

    class Meta:
        verbose_name = 'команда'
        verbose_name_plural = 'Команды'

    def __str__(self):
        return self.name


class Category(models.Model):
    name = models.CharField('Название', max_length=80, unique=True)

    class Meta:
        verbose_name = 'категория'
        verbose_name_plural = 'Категории'

    def __str__(self):
        return self.name


class Project(models.Model):
    name = models.CharField('Название', max_length=150, unique=True)

    class Meta:
        verbose_name = 'проект'
        verbose_name_plural = 'Проекты'

    def __str__(self):
        return self.name


class TaskTemplate(models.Model):
    class Priority(models.TextChoices):
        LOW = 'Низкий', 'Низкий'
        MEDIUM = 'Средний', 'Средний'
        HIGH = 'Высокий', 'Высокий'

    code = models.CharField('Код', max_length=30, unique=True)
    title = models.CharField('Название', max_length=200)
    description = models.TextField('Описание', blank=True)
    team = models.ForeignKey(Team, on_delete=models.PROTECT, verbose_name='Команда')
    category = models.ForeignKey(Category, on_delete=models.PROTECT, verbose_name='Категория')
    project = models.ForeignKey(Project, on_delete=models.PROTECT, verbose_name='Проект')
    priority = models.CharField('Приоритет', max_length=12, choices=Priority.choices, default=Priority.MEDIUM)
    minutes = models.PositiveIntegerField('Минут на задачу', validators=[MinValueValidator(1)])
    available = models.PositiveIntegerField('Доступно назначений', default=0)

    class Meta:
        verbose_name = 'шаблон задачи'
        verbose_name_plural = 'Шаблоны задач'
        constraints = [
            models.CheckConstraint(condition=models.Q(minutes__gt=0), name='task_minutes_positive'),
        ]

    def __str__(self):
        return self.title


class Draft(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)


class DraftItem(models.Model):
    draft = models.ForeignKey(Draft, on_delete=models.CASCADE, related_name='items')
    task = models.ForeignKey(TaskTemplate, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['draft', 'task'], name='unique_draft_task'),
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name='draft_quantity_positive'),
        ]


class Plan(models.Model):
    class Status(models.TextChoices):
        NEW = 'Новый', 'Новый'
        ACTIVE = 'В работе', 'В работе'
        COMPLETED = 'Выполнен', 'Выполнен'
        CANCELLED = 'Отменён', 'Отменён'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
                             verbose_name='Исполнитель', limit_choices_to={'is_staff': False})
    date = models.DateField('Дата создания', default=timezone.localdate)
    due_date = models.DateField('Срок')
    status = models.CharField('Статус', max_length=20, choices=Status.choices, default=Status.NEW)

    class Meta:
        verbose_name = 'план'
        verbose_name_plural = 'Планы'
        permissions = [('change_plan_status', 'Изменение статуса плана')]
        constraints = [
            models.CheckConstraint(condition=models.Q(due_date__gte=models.F('date')), name='plan_due_after_date'),
        ]

    def __str__(self):
        return f'План № {self.pk}'

    def status_change_error(self, status):
        if self.status == self.Status.CANCELLED and status != self.Status.CANCELLED:
            return 'Отменённый план нельзя восстановить.'
        if status == self.Status.CANCELLED and self.status not in (self.Status.NEW, self.Status.CANCELLED):
            return 'Отменить можно только новый план.'
        return None

    @transaction.atomic
    def cancel(self):
        changed = Plan.objects.filter(pk=self.pk, status=self.Status.NEW).update(status=self.Status.CANCELLED)
        if not changed:
            return False
        for task_id, quantity in PlanItem.objects.filter(plan=self).values_list('task_id', 'quantity'):
            TaskTemplate.objects.filter(pk=task_id).update(available=models.F('available') + quantity)
        self.status = self.Status.CANCELLED
        return True


class PlanItem(models.Model):
    plan = models.ForeignKey(Plan, on_delete=models.CASCADE, related_name='items')
    task = models.ForeignKey(TaskTemplate, on_delete=models.PROTECT, verbose_name='Шаблон')
    title = models.CharField('Название на момент публикации', max_length=200)
    quantity = models.PositiveIntegerField('Количество')
    minutes = models.PositiveIntegerField('Минут на задачу')

    class Meta:
        verbose_name = 'позиция плана'
        verbose_name_plural = 'Состав плана'
        constraints = [
            models.UniqueConstraint(fields=['plan', 'task'], name='unique_plan_task'),
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name='plan_quantity_positive'),
            models.CheckConstraint(condition=models.Q(minutes__gt=0), name='plan_minutes_positive'),
        ]

    def __str__(self):
        return self.title

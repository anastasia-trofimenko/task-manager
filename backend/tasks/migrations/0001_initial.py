import django.core.validators
import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]

    operations = [
        migrations.CreateModel(
            name='Team',
            fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('name', models.CharField(max_length=150, unique=True, verbose_name='Название'))],
            options={'verbose_name': 'команда', 'verbose_name_plural': 'Команды'},
        ),
        migrations.CreateModel(
            name='Category',
            fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('name', models.CharField(max_length=80, unique=True, verbose_name='Название'))],
            options={'verbose_name': 'категория', 'verbose_name_plural': 'Категории'},
        ),
        migrations.CreateModel(
            name='Project',
            fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('name', models.CharField(max_length=150, unique=True, verbose_name='Название'))],
            options={'verbose_name': 'проект', 'verbose_name_plural': 'Проекты'},
        ),
        migrations.CreateModel(
            name='TaskTemplate',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('code', models.CharField(max_length=30, unique=True, verbose_name='Код')),
                ('title', models.CharField(max_length=200, verbose_name='Название')),
                ('description', models.TextField(blank=True, verbose_name='Описание')),
                ('priority', models.CharField(choices=[('Низкий', 'Низкий'), ('Средний', 'Средний'), ('Высокий', 'Высокий')], default='Средний', max_length=12, verbose_name='Приоритет')),
                ('minutes', models.PositiveIntegerField(validators=[django.core.validators.MinValueValidator(1)], verbose_name='Минут на задачу')),
                ('available', models.PositiveIntegerField(default=0, verbose_name='Доступно назначений')),
                ('team', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='tasks.team', verbose_name='Команда')),
                ('category', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='tasks.category', verbose_name='Категория')),
                ('project', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='tasks.project', verbose_name='Проект')),
            ],
            options={'verbose_name': 'шаблон задачи', 'verbose_name_plural': 'Шаблоны задач', 'constraints': [models.CheckConstraint(condition=models.Q(minutes__gt=0), name='task_minutes_positive')]},
        ),
        migrations.CreateModel(
            name='Draft',
            fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('user', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, to=settings.AUTH_USER_MODEL))],
        ),
        migrations.CreateModel(
            name='Plan',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('date', models.DateField(default=django.utils.timezone.localdate, verbose_name='Дата создания')),
                ('due_date', models.DateField(verbose_name='Срок')),
                ('status', models.CharField(choices=[('Новый', 'Новый'), ('В работе', 'В работе'), ('Выполнен', 'Выполнен'), ('Отменён', 'Отменён')], default='Новый', max_length=20, verbose_name='Статус')),
                ('user', models.ForeignKey(limit_choices_to={'is_staff': False}, on_delete=django.db.models.deletion.PROTECT, to=settings.AUTH_USER_MODEL, verbose_name='Исполнитель')),
            ],
            options={'verbose_name': 'план', 'verbose_name_plural': 'Планы', 'permissions': [('change_plan_status', 'Изменение статуса плана')], 'constraints': [models.CheckConstraint(condition=models.Q(due_date__gte=models.F('date')), name='plan_due_after_date')]},
        ),
        migrations.CreateModel(
            name='DraftItem',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('quantity', models.PositiveIntegerField(default=1)),
                ('draft', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='items', to='tasks.draft')),
                ('task', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='tasks.tasktemplate')),
            ],
            options={'constraints': [models.UniqueConstraint(fields=('draft', 'task'), name='unique_draft_task'), models.CheckConstraint(condition=models.Q(quantity__gt=0), name='draft_quantity_positive')]},
        ),
        migrations.CreateModel(
            name='PlanItem',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(max_length=200, verbose_name='Название на момент публикации')),
                ('quantity', models.PositiveIntegerField(verbose_name='Количество')),
                ('minutes', models.PositiveIntegerField(verbose_name='Минут на задачу')),
                ('plan', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='items', to='tasks.plan')),
                ('task', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to='tasks.tasktemplate', verbose_name='Шаблон')),
            ],
            options={'verbose_name': 'позиция плана', 'verbose_name_plural': 'Состав плана', 'constraints': [models.UniqueConstraint(fields=('plan', 'task'), name='unique_plan_task'), models.CheckConstraint(condition=models.Q(quantity__gt=0), name='plan_quantity_positive'), models.CheckConstraint(condition=models.Q(minutes__gt=0), name='plan_minutes_positive')]},
        ),
    ]

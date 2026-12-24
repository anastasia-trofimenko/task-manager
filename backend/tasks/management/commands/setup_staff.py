from django.conf import settings
from django.contrib.auth.models import Group, Permission, User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction


class Command(BaseCommand):
    help = 'Создать группы и учебные учётные записи сотрудников'

    def add_arguments(self, parser):
        parser.add_argument('--demo', action='store_true', help='Установить пароли учебных аккаунтов')

    @transaction.atomic
    def handle(self, *args, **options):
        if options['demo'] and not settings.DEBUG:
            raise CommandError('Демонстрационные пароли разрешены только при DEBUG=True.')
        common = ['view_plan', 'view_planitem']
        roles = [
            ('admin', 'Администратор', common + ['view_tasktemplate', 'add_tasktemplate', 'change_tasktemplate',
                'change_plan', 'change_plan_status', 'view_team', 'add_team', 'change_team',
                'view_category', 'add_category', 'change_category', 'view_project', 'add_project', 'change_project']),
            ('manager', 'Менеджер', common + ['change_plan_status']),
        ]
        for username, name, permissions in roles:
            group, _ = Group.objects.get_or_create(name=name)
            group.permissions.set(Permission.objects.filter(content_type__app_label='tasks', codename__in=permissions))
            user, created = User.objects.get_or_create(username=username, defaults={'is_staff': True})
            if not user.is_staff:
                raise CommandError(f'Логин {username} уже занят обычным пользователем.')
            if created:
                user.set_unusable_password()
                user.save(update_fields=['password'])
            user.groups.add(group)
            self.stdout.write(f'{username}: {name}')

        if options['demo']:
            for username in ('admin', 'manager', 'alina', 'ivan'):
                user = User.objects.filter(username=username).first()
                if user is None:
                    raise CommandError(f'Нет пользователя {username}. Сначала выполните migrate.')
                if user.is_superuser or user.is_staff != (username in ('admin', 'manager')):
                    raise CommandError(f'Неожиданная роль пользователя {username}.')
                user.set_password('12345678zZ')
                user.save(update_fields=['password'])
            self.stdout.write('Пароли четырёх учебных аккаунтов установлены.')
        else:
            self.stdout.write('Задайте пароли через changepassword или setup_staff --demo.')

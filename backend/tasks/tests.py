from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import Client, SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Category, DraftItem, Plan, Project, TaskTemplate, Team
from .views import draft_data


class DraftTests(SimpleTestCase):
    def test_empty(self):
        self.assertEqual(draft_data([]), {'items': [], 'total': 0})

    def test_total(self):
        task = TaskTemplate(title='Проверка', minutes=45, available=10)
        self.assertEqual(draft_data([DraftItem(task=task, quantity=3)])['total'], 135)


class TaskAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='test-member')
        self.other = User.objects.create_user(username='test-other')
        self.task = TaskTemplate.objects.create(
            code='TEST-1', title='Проверка отчёта', description='Тестовый шаблон',
            team=Team.objects.create(name='Тестовая команда'),
            category=Category.objects.create(name='Тестовая категория'),
            project=Project.objects.create(name='Тестовый проект'),
            minutes=30, available=3,
        )
        self.client.force_authenticate(user=self.user)
        self.due = (timezone.localdate() + timedelta(days=2)).isoformat()

    def add(self):
        response = self.client.post(f'/api/draft/add/{self.task.pk}/')
        self.assertEqual(response.status_code, 200)
        return response.json()['items'][0]['id']

    def publish(self):
        self.add()
        self.add()
        response = self.client.post('/api/plans/', {'due_date': self.due}, format='json')
        self.assertEqual(response.status_code, 201)
        return response.json()['plan_id']

    def assert_available(self, value):
        self.task.refresh_from_db()
        self.assertEqual(self.task.available, value)

    def test_import(self):
        self.assertTrue(Plan.objects.filter(pk=2001).exists())
        self.assertTrue(TaskTemplate.objects.filter(code='DEV-01').exists())

    def test_search_filter_sort(self):
        longer = TaskTemplate.objects.create(
            code='TEST-2', title='Проверка отчёта за месяц',
            team=self.task.team, category=self.task.category,
            project=self.task.project, minutes=60, available=1,
        )
        params = {
            'search': 'проверка ОТЧЁТА',
            'category': self.task.category.name,
            'ordering': '-minutes',
        }
        response = self.client.get('/api/tasks/', params)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [item['id'] for item in response.json()['tasks']],
            [longer.pk, self.task.pk],
        )
        params['ordering'] = 'minutes'
        response = self.client.get('/api/tasks/', params)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [item['id'] for item in response.json()['tasks']],
            [self.task.pk, longer.pk],
        )

    def test_register_login_logout(self):
        self.client.force_authenticate(user=None)
        password = 'Strong-test-password-813!'
        response = self.client.post('/api/register/', {'username': 'new-member', 'password1': password, 'password2': password}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.client.get('/api/session/').json()['username'], 'new-member')
        self.client.post('/api/logout/')
        self.assertEqual(self.client.get('/api/session/').json()['username'], '')
        self.assertEqual(self.client.post('/api/login/', {'username': 'new-member', 'password': 'wrong'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/login/', {'username': 'new-member', 'password': password}, format='json').status_code, 200)
        self.client.post('/api/logout/')
        duplicate = self.client.post('/api/register/', {
            'username': 'new-member', 'password1': password, 'password2': password,
        }, format='json')
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(User.objects.filter(username='new-member').count(), 1)

    def test_publish_and_snapshot(self):
        plan_id = self.publish()
        self.assert_available(1)
        self.assertEqual(self.client.get('/api/draft/').json()['items'], [])
        TaskTemplate.objects.filter(pk=self.task.pk).update(title='Новое название', minutes=99)
        plan = self.client.get('/api/plans/my/').json()['plans'][0]
        self.assertEqual(plan['id'], plan_id)
        self.assertEqual(plan['total'], 60)
        self.assertEqual(plan['items'][0]['title'], 'Проверка отчёта')

    def test_draft_update_delete_and_capacity(self):
        item = self.add()
        url = f'/api/draft/{item}/'
        self.assertEqual(self.client.patch(url, {'quantity': 4}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'quantity': 3}, format='json').json()['total'], 90)
        TaskTemplate.objects.filter(pk=self.task.pk).update(available=1)
        self.assertEqual(self.client.post('/api/plans/', {'due_date': self.due}, format='json').status_code, 400)
        self.assertEqual(self.client.get('/api/draft/').json()['items'][0]['quantity'], 3)
        self.assertEqual(self.client.delete(url).json()['items'], [])

    def test_empty_draft_and_past_due(self):
        self.assertEqual(self.client.post('/api/plans/', {'due_date': self.due}, format='json').status_code, 400)
        self.add()
        past = (timezone.localdate() - timedelta(days=1)).isoformat()
        self.assertEqual(self.client.post('/api/plans/', {'due_date': past}, format='json').status_code, 400)

    def test_cancel_once(self):
        plan_id = self.publish()
        url = f'/api/plans/{plan_id}/cancel/'
        self.assertEqual(self.client.post(url).json()['status'], Plan.Status.CANCELLED)
        self.assert_available(3)
        self.assertEqual(self.client.post(url).status_code, 400)
        self.assert_available(3)

    def test_other_user_cannot_access(self):
        plan_id = self.publish()
        self.assert_available(1)
        another_item_id = self.add()
        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get('/api/plans/my/').json()['plans'], [])
        self.assertEqual(self.client.delete(f'/api/draft/{another_item_id}/').status_code, 404)
        self.assertEqual(self.client.post(f'/api/plans/{plan_id}/cancel/').status_code, 404)
        self.assertEqual(self.client.get('/api/plans/manage/').status_code, 403)
        self.assertEqual(self.client.get('/api/draft/').json()['items'], [])
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.get('/api/draft/').json()['items'][0]['id'], another_item_id)
        self.assertEqual(Plan.objects.get(pk=plan_id).status, Plan.Status.NEW)
        self.assert_available(1)

    def test_completed_cannot_cancel(self):
        plan_id = self.publish()
        Plan.objects.filter(pk=plan_id).update(status=Plan.Status.COMPLETED)
        self.assertEqual(self.client.post(f'/api/plans/{plan_id}/cancel/').status_code, 400)
        self.assert_available(1)

    @override_settings(DEBUG=True)
    def test_demo_accounts(self):
        call_command('setup_staff', '--demo', verbosity=0)
        for username in ('admin', 'manager', 'alina', 'ivan'):
            user = User.objects.get(username=username)
            self.assertTrue(user.check_password('12345678zZ'))
            self.assertEqual(user.is_staff, username in ('admin', 'manager'))

    def test_staff_permissions(self):
        plan_id = self.publish()
        url = f'/api/plans/{plan_id}/'
        call_command('setup_staff', verbosity=0)
        self.client.force_authenticate(user=User.objects.get(username='manager'))
        self.assertEqual(self.client.get('/api/plans/manage/').status_code, 200)
        self.assertEqual(self.client.patch(url, {'user': self.other.pk}, format='json').status_code, 403)
        self.assertEqual(self.client.post('/api/tasks/add/', {}, format='json').status_code, 403)
        self.assertEqual(self.client.patch(url, {'status': Plan.Status.CANCELLED}, format='json').status_code, 200)
        self.assert_available(3)
        self.assertEqual(self.client.patch(url, {'status': Plan.Status.NEW}, format='json').status_code, 400)
        admin = User.objects.get(username='admin')
        self.client.force_authenticate(user=admin)
        self.assertEqual(self.client.patch(url, {'user': admin.pk}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'user': self.other.pk}, format='json').status_code, 200)
        self.assertEqual(Plan.objects.get(pk=plan_id).user_id, self.other.pk)
        data = {'code': 'TEST-2', 'title': 'Шаблон', 'description': '', 'team': 'Новая команда',
                'category': 'Новая категория', 'project': 'Новый проект', 'priority': 'Средний',
                'minutes': 45, 'available': 2}
        self.assertEqual(self.client.post('/api/tasks/add/', data, format='json').status_code, 201)
        self.assertTrue(Team.objects.filter(name='Новая команда').exists())

    def test_session_info_includes_server_date(self):
        response = self.client.get('/api/session/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['today'], timezone.localdate().isoformat())

    def test_register_rejects_get(self):
        self.assertEqual(self.client.get('/api/register/').status_code, 405)

    def test_search_handles_regex_characters(self):
        TaskTemplate.objects.filter(pk=self.task.pk).update(title='Проверить (скобки)')
        response = self.client.get('/api/tasks/', {'search': '('})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['id'] for item in response.json()['tasks']], [self.task.pk])

    def test_session_api_requires_csrf(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        csrf_token = client.get('/api/session/').json()['csrfToken']
        url = f'/api/draft/add/{self.task.pk}/'

        response = client.post(url, data='{}', content_type='application/json')
        self.assertEqual(response.status_code, 403)

        response = client.post(
            url,
            data='{}',
            content_type='application/json',
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(response.status_code, 200)

    def test_admin_can_edit_task_template(self):
        call_command('setup_staff', verbosity=0)
        admin = User.objects.get(username='admin')
        self.client.force_authenticate(user=admin)

        response = self.client.post(
            f'/api/tasks/{self.task.pk}/',
            {
                'code': self.task.code,
                'title': 'Обновлённый шаблон',
                'description': 'Новое описание',
                'team': 'Новая команда',
                'category': self.task.category.name,
                'project': self.task.project.name,
                'priority': TaskTemplate.Priority.HIGH,
                'minutes': 50,
                'available': 4,
            },
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        self.assertEqual(self.task.title, 'Обновлённый шаблон')
        self.assertEqual(self.task.minutes, 50)
        self.assertEqual(self.task.team.name, 'Новая команда')

    def test_admin_can_rename_directory(self):
        call_command('setup_staff', verbosity=0)
        admin = User.objects.get(username='admin')
        admin_client = Client()
        admin_client.force_login(admin)

        response = admin_client.post(
            f'/admin/tasks/category/{self.task.category_id}/change/',
            {'name': 'Обновлённая категория', '_save': 'Сохранить'},
        )
        self.assertEqual(response.status_code, 302)
        self.task.category.refresh_from_db()
        self.assertEqual(self.task.category.name, 'Обновлённая категория')

        manager_client = Client()
        manager_client.force_login(User.objects.get(username='manager'))
        self.assertEqual(manager_client.get('/admin/tasks/category/').status_code, 403)


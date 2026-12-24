import csv
from datetime import date
from pathlib import Path

from django.contrib.auth.hashers import make_password
from django.db import migrations


def import_plans(apps, schema_editor):
    db = schema_editor.connection.alias
    def table(name, app='tasks'):
        return apps.get_model(app, name).objects.using(db)

    users = table('User', 'auth')
    teams, categories, projects = table('Team'), table('Category'), table('Project')
    tasks, plans, items = table('TaskTemplate'), table('Plan'), table('PlanItem')
    source = Path(__file__).resolve().parents[3] / 'source_tasks.csv'
    with source.open(encoding='utf-8-sig', newline='') as file:
        for row in csv.DictReader(file, delimiter=';'):
            user, _ = users.get_or_create(username=row['username'], defaults={'password': make_password(None)})
            plan = plans.create(id=int(row['plan_id']), user=user, date=date.fromisoformat(row['date']),
                                due_date=date.fromisoformat(row['due_date']), status=row['status'])
            columns = ['codes', 'titles', 'descriptions', 'teams', 'categories', 'projects', 'priorities', 'minutes', 'available', 'quantities']
            for code, title, description, team_name, category_name, project_name, priority, minutes, available, quantity in zip(
                *(row[column].split('|') for column in columns), strict=True
            ):
                team, _ = teams.get_or_create(name=team_name)
                category, _ = categories.get_or_create(name=category_name)
                project, _ = projects.get_or_create(name=project_name)
                # Доступность уже учитывает опубликованные планы из CSV.
                task, _ = tasks.get_or_create(code=code, defaults={
                    'title': title, 'description': description, 'team': team,
                    'category': category, 'project': project, 'priority': priority,
                    'minutes': int(minutes), 'available': int(available),
                })
                items.create(plan=plan, task=task, title=title, minutes=int(minutes), quantity=int(quantity))


class Migration(migrations.Migration):
    dependencies = [('tasks', '0001_initial')]
    operations = [migrations.RunPython(import_plans)]

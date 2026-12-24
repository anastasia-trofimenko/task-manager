# Запуск и проверка проекта

Инструкция для Windows (PowerShell). Нужны Git, Python 3.14 и Node.js 24. База SQLite создаётся автоматически; устанавливать сервер базы данных не нужно.

## 1. Скачать проект и подготовить окружение

```powershell
git clone https://github.com/anastasia-trofimenko/task-manager.git
cd task-manager
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/manage.py migrate
.\.venv\Scripts\python.exe backend/manage.py setup_staff
npm.cmd --prefix frontend ci
```

Активация виртуального окружения не обязательна. Миграции создают таблицы и импортируют исходные данные из source_tasks.csv: 6 планов и 9 шаблонов задач.

## 2. Учётные записи

Задайте любые собственные пароли (не менее 8 символов, не слишком простые):

```powershell
.\.venv\Scripts\python.exe backend/manage.py changepassword admin
.\.venv\Scripts\python.exe backend/manage.py changepassword manager
.\.venv\Scripts\python.exe backend/manage.py changepassword alina
.\.venv\Scripts\python.exe backend/manage.py changepassword ivan
```

| Логин | Возможности |
|---|---|
| admin | Каталог, добавление и изменение шаблонов, все планы, смена статуса, исполнителя и дат |
| manager | Просмотр всех планов, изменение статуса |
| alina | Каталог, черновик, собственные планы (есть импортированная история) |
| ivan | Каталог, черновик, собственные планы (есть импортированная история) |

Также можно зарегистрировать обычного пользователя на сайте. Пароли и локальная БД в Git не хранятся.

## 3. Запустить серверы

В первом терминале из корня проекта:

```powershell
.\.venv\Scripts\python.exe backend/manage.py runserver 127.0.0.1:8000
```

Во втором терминале из корня проекта:

```powershell
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --strictPort
```

Сайт: http://127.0.0.1:5173/. Панель Django: http://127.0.0.1:8000/admin/. Оба терминала должны оставаться открытыми. Используйте один и тот же адрес сайта при входе и последующих действиях, не смешивайте localhost и 127.0.0.1.

## 4. Проверить функциональность

1. В гостевом режиме открыть каталог, найти «Проверить», выбрать категорию и сортировку.
2. Войти как alina. Добавить доступный шаблон в черновик, поменять количество, удалить позицию с подтверждением.
3. Добавить задачу снова, указать текущую или будущую дату и опубликовать план. Запомнить номер.
4. Открыть «Мои планы», найти новый план, открыть его состав и проверить время. Отменить новый план и проверить, что число доступных назначений вернулось.
5. Выйти и войти как manager. Открыть «Все планы», изменить статус другого нового плана на «В работе». Поля исполнителя и даты недоступны для редактирования.
6. Войти как admin. Создать шаблон с уникальным кодом, заполнить справочники, оценку и доступность. Изменить шаблон. В разделе «Все планы» изменить срок или исполнителя.
7. Проверить неверный пароль, повторную регистрацию с занятым логином, удаление и отмену с подтверждением. Проверить отображение пустых списков.

## 5. Проверить базу и тесты

В отдельном терминале:

```powershell
.\.venv\Scripts\python.exe backend/manage.py check
.\.venv\Scripts\python.exe backend/manage.py showmigrations tasks
.\.venv\Scripts\python.exe backend/manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe backend/manage.py test tasks
npm.cmd --prefix frontend run build
```

Проверить состав таблиц и начальные данные (до ручного добавления записей):

```powershell
.\.venv\Scripts\python.exe backend/manage.py shell -c "from tasks.models import TaskTemplate, Plan, PlanItem; from django.db import connection; print(connection.introspection.table_names()); print('Шаблоны:', TaskTemplate.objects.count(), 'Планы:', Plan.objects.count(), 'Позиции:', PlanItem.objects.count())"
```

На чистой базе ожидаются 9 шаблонов, 6 планов и 12 позиций. Автотесты используют отдельную тестовую базу.

## Если возникла ошибка

- Нет Django: выполнить установку зависимостей именно через .venv\\Scripts\\python.exe.
- Порт 8000 или 5173 занят: остановить старый сервер, затем запустить снова.
- Ошибка входа: проверить логин и назначенный пароль; команду changepassword можно повторить.
- При обновлении уже скачанного проекта достаточно git pull, затем migrate и npm ci. Не удаляйте базу, чтобы не потерять введённые данные.

Проект предназначен для локальной учебной проверки, не для открытого размещения в интернете с текущими настройками Django.

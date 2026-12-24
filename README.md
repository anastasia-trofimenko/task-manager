# Менеджер задач

Учебное веб-приложение для формирования рабочих планов из шаблонов задач. React, Vite, Django REST Framework, SQLite. Отдельный интерфейс сотрудника, менеджера и администратора.

## Возможности

- Каталог шаблонов: поиск по названию, коду и команде, фильтры, сортировка по названию и трудоёмкости.
- Регистрация, вход, выход, личный черновик с изменением количества, подтверждением удаления и общей нагрузкой.
- Публикация плана со сроком, проверка доступности, сохранение истории; отмена нового плана освобождает назначения ровно один раз.
- Менеджер видит все планы и изменяет только статус; администратор редактирует также исполнителя, даты, шаблоны и справочники.
- Миграция импортирует девять шаблонов и шесть демонстрационных планов из source_tasks.csv; 12 автоматических тестов.

## Первый запуск (Windows PowerShell)

Из папки проекта. Требуется Python 3.14 и Node.js 24 (как в исходном учебном проекте).

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\manage.py migrate
.\.venv\Scripts\python.exe backend\manage.py setup_staff
npm.cmd --prefix frontend ci
```

Задайте собственные пароли сотрудникам и демонстрационным исполнителям. Пароли не хранятся в репозитории:

```powershell
.\.venv\Scripts\python.exe backend\manage.py changepassword admin
.\.venv\Scripts\python.exe backend\manage.py changepassword manager
.\.venv\Scripts\python.exe backend\manage.py changepassword alina
.\.venv\Scripts\python.exe backend\manage.py changepassword ivan
```

Импортированные пользователи alina и ivan могут сразу видеть свои старые планы после назначения пароля. Также можно зарегистрировать нового пользователя через сайт. Повторно запускать импорт не требуется.

## Запуск

Первый терминал:

```powershell
.\.venv\Scripts\python.exe backend\manage.py runserver
```

Второй терминал:

```powershell
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --strictPort
```

Откройте http://127.0.0.1:5173/. Vite проксирует /api на Django. Стандартная Django-админка доступна на http://127.0.0.1:8000/admin/.

## Проверки

```powershell
.\.venv\Scripts\python.exe backend\manage.py check
.\.venv\Scripts\python.exe backend\manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe backend\manage.py test tasks
npm.cmd --prefix frontend run build
```

Django запускает тесты в отдельной базе. Приложение рассчитано на локальную учебную разработку; для публикации нужно отдельно настроить DEBUG, ALLOWED_HOSTS, HTTPS, управление секретами и статические файлы.

## Документация

- [Техническое задание](requirements.md)
- [Исходные данные](source_tasks.csv)
- [ER-диаграмма](docs/er-diagram.drawio.svg) · [Описание модели](docs/er-diagram.md)
- [Блок-схемы с изображениями](docs/flowcharts.md)
- [REST API](docs/api.md)
- [Сценарии приёмки и список необходимых скриншотов](docs/acceptance.md)

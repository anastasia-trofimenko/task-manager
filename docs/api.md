# REST API

Все адреса относительно /api/. DRF использует сессионную аутентификацию Django; Basic Auth отключена. Для изменяющих запросов нужен CSRF-токен из GET session/. В ответе session также передаётся серверная текущая дата today. Ошибки возвращаются JSON с detail либо полями формы. Даты ISO YYYY-MM-DD.

| Метод | Путь | Доступ / назначение |
|---|---|---|
| GET | session/ | Текущая сессия, права, CSRF |
| POST | register/ | username, password1, password2 |
| POST | login/ | username, password |
| POST | logout/ | Завершение сессии |
| GET | tasks/ | Каталог; search, category, priority, ordering |
| POST | tasks/add/ | Администратор: создание |
| POST | tasks/{id}/ | Администратор: изменение |
| GET | draft/ | Исполнитель: личный черновик |
| POST | draft/add/{task_id}/ | Добавление одного назначения |
| PATCH | draft/{item_id}/ | quantity |
| DELETE | draft/{item_id}/ | Удаление позиции |
| POST | plans/ | due_date; публикация, ответ plan_id |
| GET | plans/my/ | Только собственные планы |
| POST | plans/{id}/cancel/ | Отмена своего нового плана |
| GET | plans/manage/ | Сотрудники с правами: все планы |
| PATCH | plans/{id}/ | Менеджер — только status; администратор — user, date, due_date, status |

Публикация и отмена выполняются в транзакции SQLite IMMEDIATE. Чужие идентификаторы не дают доступ к черновику и отмене. Отмена терминальна. Клиент не передаёт оценку времени или доступность при публикации; сервер использует актуальную базу.

import { useEffect, useState } from "react";
import { apiRequest, formatMinutes } from "./api";
import { Alert, Modal, PageHeading } from "./ui";

function DirectoryField({ name, label, value, options }) {
  const [selected, setSelected] = useState(value || "");
  const adding = selected === "__new__";

  return (
    <div className="directory-field">
      <label>
        {label}
        <select
          name={adding ? undefined : name}
          value={selected}
          onChange={event => setSelected(event.target.value)}
          required
        >
          <option value="" disabled>Выберите значение</option>
          {options.map(option => <option key={option} value={option}>{option}</option>)}
          <option value="__new__">Добавить новое...</option>
        </select>
      </label>
      {adding && (
        <label>
          Новое значение
          <input name={name} maxLength={name === "category" ? 80 : 150} required />
        </label>
      )}
    </div>
  );
}

function TaskForm({ task, data, session, onClose, onSave }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const url = task.id ? `/api/tasks/${task.id}/` : "/api/tasks/add/";
    setPending(true);
    setError("");

    try {
      const saved = await apiRequest(url, "POST", session.csrfToken, values);
      onSave(saved);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal title={task.id ? "Изменить задачу" : "Добавить задачу"} pending={pending} onClose={onClose}>
      <form onSubmit={submit}>
        <label>Название<input name="title" defaultValue={task.title} maxLength={200} required /></label>
        <label>Описание<textarea name="description" defaultValue={task.description} rows={3} /></label>
        <div className="form-grid">
          <label>Код<input name="code" defaultValue={task.code} maxLength={30} required /></label>
          <label>
            Приоритет
            <select name="priority" defaultValue={task.priority || "Средний"}>
              {data.priorities.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <DirectoryField name="team" label="Команда" value={task.team} options={data.teams} />
          <DirectoryField name="category" label="Категория" value={task.category} options={data.categories} />
          <DirectoryField name="project" label="Проект" value={task.project} options={data.projects} />
          <label>
            Время, мин.
            <input name="minutes" type="number" min="1" max="1000000" defaultValue={task.minutes || 30} required />
          </label>
          <label>
            Доступно назначений
            <input name="available" type="number" min="0" max="1000000" defaultValue={task.available ?? 0} required />
          </label>
        </div>
        <Alert>{error}</Alert>
        <div className="actions">
          <button type="button" onClick={onClose} disabled={pending}>Отмена</button>
          <button className="primary" disabled={pending}>Сохранить</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Catalog({ session }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [ordering, setOrdering] = useState("title");
  const [editing, setEditing] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState(false);

  const member = !!session.username && !session.isStaff;
  const showActions = !session.isStaff || session.canEditTasks;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ search: search.trim(), category, priority, ordering });
    setError("");
    apiRequest("/api/tasks/?" + params, "GET", undefined, undefined, controller.signal)
      .then(setData)
      .catch(error => {
        if (error.name !== "AbortError") setError(error.message);
      });
    return () => controller.abort();
  }, [search, category, priority, ordering, revision]);

  useEffect(() => {
    if (!member) return;
    const controller = new AbortController();
    apiRequest("/api/draft/", "GET", session.csrfToken, undefined, controller.signal)
      .then(setDraft)
      .catch(error => {
        if (error.name !== "AbortError") setActionError(error.message);
      });
    return () => controller.abort();
  }, [member, session.csrfToken]);

  async function updateDraft(url, method, body) {
    setPending(true);
    setActionError("");
    try {
      setDraft(await apiRequest(url, method, session.csrfToken, body));
    } catch (error) {
      setActionError(error.message);
      setRevision(value => value + 1);
    } finally {
      setPending(false);
    }
  }

  function resetFilters() {
    setSearch("");
    setCategory("");
    setPriority("");
    setOrdering("title");
  }

  function taskActions(task) {
    if (session.isStaff) {
      return session.canEditTasks
        ? <button onClick={() => setEditing(task)}>Изменить</button>
        : null;
    }

    if (!session.username) {
      return task.available > 0 ? <a href="/login">Войти и добавить</a> : "—";
    }

    const item = draft?.items.find(item => item.task_id === task.id);

    if (!item) {
      return (
        <button
          className="primary"
          disabled={!draft || pending || task.available === 0}
          onClick={() => updateDraft(`/api/draft/add/${task.id}/`, "POST")}
        >
          Добавить
        </button>
      );
    }

    return (
      <div className="quantity">
        <button
          aria-label={"Уменьшить: " + task.title}
          disabled={pending}
          onClick={() => {
            if (item.quantity > 1) {
              updateDraft(`/api/draft/${item.id}/`, "PATCH", { quantity: item.quantity - 1 });
            } else if (window.confirm("Удалить задачу из черновика?")) {
              updateDraft(`/api/draft/${item.id}/`, "DELETE");
            }
          }}
        >−</button>
        <span>{item.quantity}</span>
        <button
          aria-label={"Увеличить: " + task.title}
          disabled={pending || item.quantity >= task.available}
          onClick={() => updateDraft(`/api/draft/${item.id}/`, "PATCH", { quantity: item.quantity + 1 })}
        >+</button>
      </div>
    );
  }

  return (
    <>
      <PageHeading title="Каталог задач">
        {session.canAddTasks && data && (
          <button className="primary" onClick={() => setEditing({})}>Добавить задачу</button>
        )}
        {member && draft && (
          <a className="button" href="/draft">Черновик ({draft.items.length})</a>
        )}
      </PageHeading>
      <div className="filters">
        <label>
          Поиск
          <input type="search" placeholder="Название, команда, код" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label>
          Категория
          <select value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">Все категории</option>
            {data?.categories.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Приоритет
          <select value={priority} onChange={event => setPriority(event.target.value)}>
            <option value="">Все приоритеты</option>
            {data?.priorities.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Сортировка
          <select value={ordering} onChange={event => setOrdering(event.target.value)}>
            <option value="title">Название А–Я</option>
            <option value="-title">Название Я–А</option>
            <option value="minutes">Время ↑</option>
            <option value="-minutes">Время ↓</option>
          </select>
        </label>
        <button onClick={resetFilters}>Сбросить</button>
      </div>

      <Alert>{error || actionError}</Alert>
      {!data && !error && <p>Загрузка...</p>}
      {data && !error && (
        <>
          <p className="muted count">Найдено: {data.tasks.length}</p>
          <div className="table-wrap">
            <table className="catalog">
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Задача</th>
                  <th>Команда / проект</th>
                  <th>Категория</th>
                  <th>Приоритет</th>
                  <th>Время</th>
                  <th>Доступно</th>
                  {showActions && <th>Действие</th>}
                </tr>
              </thead>
              <tbody>
                {data.tasks.map(task => (
                  <tr key={task.id}>
                    <td className="nowrap">{task.code}</td>
                    <td><strong>{task.title}</strong><small>{task.description}</small></td>
                    <td>{task.team}<small>{task.project}</small></td>
                    <td>{task.category}</td>
                    <td>{task.priority}</td>
                    <td className="nowrap">{formatMinutes(task.minutes)}</td>
                    <td className={task.available ? "" : "danger-text"}>{task.available}</td>
                    {showActions && <td>{taskActions(task)}</td>}
                  </tr>
                ))}
                {!data.tasks.length && (
                  <tr><td colSpan={showActions ? 8 : 7}>Задачи не найдены.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      {editing && (
        <TaskForm
          task={editing}
          data={data}
          session={session}
          onClose={() => setEditing(null)}
          onSave={() => {
            setEditing(null);
            setRevision(value => value + 1);
          }}
        />
      )}
    </>
  );
}

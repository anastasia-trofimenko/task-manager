import { useEffect, useState } from "react";
import { apiRequest, formatMinutes } from "./api";
import { Alert, Empty, Icon, Modal, PageHeading, Priority } from "./ui";

function DirectoryField({ name, label, value, options }) {
  return <label>{label}<input name={name} defaultValue={value || ""} list={name + "-list"} maxLength={name === "category" ? 80 : 150} required /><datalist id={name + "-list"}>{options.map(option => <option key={option} value={option} />)}</datalist></label>;
}

function TaskForm({ task, data, session, onClose, onSave }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true); setError("");
    try {
      const saved = await apiRequest(task.id ? `/api/tasks/${task.id}/` : "/api/tasks/add/", "POST", session.csrfToken, values);
      onSave(saved);
    } catch (error) { setError(error.message); } finally { setPending(false); }
  }
  return <Modal title={task.id ? "Редактировать шаблон" : "Новый шаблон задачи"} pending={pending} onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <label>Название<input name="title" defaultValue={task.title} maxLength={200} required /></label>
      <label>Описание<textarea name="description" defaultValue={task.description} rows={3} /></label>
      <div className="form-grid">
        <label>Код<input name="code" defaultValue={task.code} maxLength={30} required /></label>
        <label>Приоритет<select name="priority" defaultValue={task.priority || "Средний"}>{data.priorities.map(value => <option key={value}>{value}</option>)}</select></label>
        <DirectoryField name="team" label="Команда" value={task.team} options={data.teams} />
        <DirectoryField name="category" label="Категория" value={task.category} options={data.categories} />
        <DirectoryField name="project" label="Проект" value={task.project} options={data.projects} />
        <label>Оценка, мин<input name="minutes" type="number" min="1" max="1000000" defaultValue={task.minutes || 30} required /></label>
        <label>Доступно назначений<input name="available" type="number" min="0" max="1000000" defaultValue={task.available ?? 0} required /></label>
      </div>
      <p className="muted small">Можно выбрать значение из справочника или ввести новое.</p>
      <Alert>{error}</Alert>
      <div className="actions"><button type="button" className="secondary" onClick={onClose} disabled={pending}>Отмена</button><button className="primary" disabled={pending}>Сохранить</button></div>
    </form>
  </Modal>;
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
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const member = !!session.username && !session.isStaff;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({search: search.trim(), category, priority, ordering});
    setError("");
    apiRequest("/api/tasks/?" + params, "GET", undefined, undefined, controller.signal)
      .then(setData).catch(error => { if (error.name !== "AbortError") setError(error.message); });
    return () => controller.abort();
  }, [search, category, priority, ordering, revision]);

  useEffect(() => {
    if (!member) return;
    const controller = new AbortController();
    apiRequest("/api/draft/", "GET", session.csrfToken, undefined, controller.signal)
      .then(setDraft).catch(error => { if (error.name !== "AbortError") setActionError(error.message); });
    return () => controller.abort();
  }, [member, session.csrfToken]);

  async function update(url, method, body) {
    setPending(true); setActionError(""); setNotice("");
    try { setDraft(await apiRequest(url, method, session.csrfToken, body)); }
    catch (error) { setActionError(error.message); }
    finally { setPending(false); }
  }

  function reset() { setSearch(""); setCategory(""); setPriority(""); setOrdering("title"); }

  function controls(task) {
    if (session.isStaff) return session.canEditTasks ? <button className="secondary" onClick={() => setEditing(task)}>Изменить</button> : null;
    if (!session.username) return task.available > 0 ? <a className="button secondary" href="/login">Войти и добавить</a> : null;
    const item = draft?.items.find(item => item.task_id === task.id);
    if (!item) return <button className="primary" disabled={!draft || pending || !task.available} onClick={() => update(`/api/draft/add/${task.id}/`, "POST")}><Icon name="plus" /> В план</button>;
    return <div className="quantity">
      <button aria-label={"Уменьшить: " + task.title} disabled={pending} onClick={() => {
        if (item.quantity > 1) update(`/api/draft/${item.id}/`, "PATCH", {quantity: item.quantity - 1});
        else if (window.confirm(`Убрать «${task.title}» из черновика?`)) update(`/api/draft/${item.id}/`, "DELETE");
      }}>−</button><strong aria-live="polite">{item.quantity}</strong>
      <button aria-label={"Увеличить: " + task.title} disabled={pending || item.quantity >= task.available} onClick={() => update(`/api/draft/${item.id}/`, "PATCH", {quantity: item.quantity + 1})}>+</button>
    </div>;
  }

  return <>
    <PageHeading eyebrow="РАБОЧЕЕ ПРОСТРАНСТВО" title="Каталог задач" description="Выберите задачи и соберите рабочий план.">
      {session.canAddTasks && data && <button className="primary" onClick={() => setEditing({})}><Icon name="plus" /> Новый шаблон</button>}
      {member && draft && <a className="button primary" href="/draft">Черновик · {draft.items.reduce((sum, item) => sum + item.quantity, 0)} <Icon name="arrow" /></a>}
    </PageHeading>
    <div className="filter-bar">
      <label>Поиск<div className="search-input"><Icon name="search" /><input type="search" placeholder="Название, команда или код" value={search} onChange={e => setSearch(e.target.value)} /></div></label>
      <label>Категория<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Все категории</option>{data?.categories.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Приоритет<select value={priority} onChange={e => setPriority(e.target.value)}><option value="">Все приоритеты</option>{data?.priorities.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Сортировка<select value={ordering} onChange={e => setOrdering(e.target.value)}><option value="title">Название А–Я</option><option value="-title">Название Я–А</option><option value="minutes">Сначала короткие</option><option value="-minutes">Сначала длинные</option></select></label>
      <button className="text-button" onClick={reset}>Сбросить</button>
    </div>
    <Alert>{error || actionError}</Alert>
    {notice && <p className="notice" role="status">{notice}</p>}
    {!data && !error && <p role="status">Загрузка каталога…</p>}
    {data && !error && <>
      <p className="result-count">Найдено шаблонов: <strong>{data.tasks.length}</strong></p>
      {!data.tasks.length && <Empty title="Задачи не найдены"><button className="secondary" onClick={reset}>Сбросить фильтры</button></Empty>}
      <div className="task-grid">{data.tasks.map(task => <article className="task-card" key={task.id}>
        <div className="card-top"><span className="task-code">{task.code}</span><Priority value={task.priority} /></div>
        <h2>{task.title}</h2><p className="task-description">{task.description || "Описание не добавлено."}</p>
        <dl className="task-meta"><div><dt>Команда</dt><dd>{task.team}</dd></div><div><dt>Категория</dt><dd>{task.category}</dd></div><div><dt>Проект</dt><dd>{task.project}</dd></div></dl>
        <div className="card-bottom"><div><strong className="duration"><Icon name="clock" />{formatMinutes(task.minutes)}</strong><small className={task.available ? "muted" : "danger-text"}>{task.available ? "Доступно: " + task.available : "Нет назначений"}</small></div>{controls(task)}</div>
      </article>)}</div>
    </>}
    {editing && <TaskForm task={editing} data={data} session={session} onClose={() => setEditing(null)} onSave={task => { setEditing(null); setNotice(`«${task.title}» — сохранено.`); setRevision(value => value + 1); }} />}
  </>;
}

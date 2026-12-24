import { useEffect, useState } from "react";
import { apiRequest, formatDate, formatMinutes } from "./api";
import { Alert, Empty, Icon, Modal, PageHeading, Status } from "./ui";

function PlanDetails({ plan, data, session, staff, onSave, onClose }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const canEdit = staff && session.canEditPlans;
  const canChange = staff && (canEdit || session.canChangeStatus);
  const allowedStatuses = data.statuses.filter(value => {
    if (plan.status === "Отменён") return value === "Отменён";
    return value !== "Отменён" || plan.status === "Новый";
  });
  async function save(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.status === "Отменён" && plan.status !== "Отменён" && !window.confirm("Отменить этот план? Назначения будут освобождены.")) return;
    setPending(true); setError("");
    try { onSave(await apiRequest(`/api/plans/${plan.id}/`, "PATCH", session.csrfToken, values)); }
    catch (error) { setError(error.message); } finally { setPending(false); }
  }
  async function cancel() {
    if (!window.confirm(`Отменить план № ${plan.id}?`)) return;
    setPending(true); setError("");
    try { onSave(await apiRequest(`/api/plans/${plan.id}/cancel/`, "POST", session.csrfToken)); }
    catch (error) { setError(error.message); } finally { setPending(false); }
  }
  return <Modal title={`План № ${plan.id}`} pending={pending} onClose={onClose}>
    <form className="modal-form" onSubmit={save}>
      <div className="form-grid">
        {staff && <div>{canEdit ? <label>Исполнитель<select name="user" defaultValue={plan.user}>{data.users.map(user => <option key={user.id} value={user.id}>{user.username}</option>)}</select></label> : <><span className="muted small">Исполнитель</span><strong className="detail-value">{plan.username}</strong></>}</div>}
        {canEdit ? <label>Дата создания<input type="date" name="date" defaultValue={plan.date} required /></label> : <div><span className="muted small">Дата создания</span><strong className="detail-value">{formatDate(plan.date)}</strong></div>}
        {canEdit ? <label>Срок<input type="date" name="due_date" defaultValue={plan.due_date} required /></label> : <div><span className="muted small">Срок</span><strong className="detail-value">{formatDate(plan.due_date)}</strong></div>}
        <div><span className="muted small">Текущий статус</span><div className="detail-value"><Status value={plan.status} /></div></div>
      </div>
      <section className="plan-items"><h3>Состав плана</h3>{plan.items.map(item => <div className="detail-row" key={item.id}><span>{item.title}</span><span>{item.quantity} × {formatMinutes(item.minutes)}</span></div>)}</section>
      <div className="total-line"><span>Общая нагрузка</span><strong>{formatMinutes(plan.total)}</strong></div>
      {canChange && <label>Изменить статус<select name="status" defaultValue={plan.status}>{allowedStatuses.map(value => <option key={value}>{value}</option>)}</select></label>}
      <Alert>{error}</Alert>
      <div className="actions"><button type="button" className="secondary" disabled={pending} onClick={onClose}>Закрыть</button>
        {canChange && <button className="primary" disabled={pending}>Сохранить</button>}
        {!staff && plan.status === "Новый" && <button type="button" className="danger" disabled={pending} onClick={cancel}>{pending ? "Отмена…" : "Отменить план"}</button>}
      </div>
    </form>
  </Modal>;
}

export default function Plans({ session, staff = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(staff ? "/api/plans/manage/" : "/api/plans/my/", "GET", session.csrfToken, undefined, controller.signal)
      .then(setData).catch(error => { if (error.name !== "AbortError") setError(error.message); });
    return () => controller.abort();
  }, [session.csrfToken, staff]);

  const query = search.trim().toLowerCase().replace(/^№\s*/, "");
  const plans = data?.plans.filter(plan => (!status || plan.status === status) && (String(plan.id).includes(query) || (staff && plan.username.toLowerCase().includes(query)))) || [];
  const selectedPlan = data?.plans.find(plan => plan.id === selected);
  function save(updated) {
    setData(current => ({...current, plans: current.plans.map(plan => plan.id === updated.id ? updated : plan)}));
    setSelected(null);
  }

  return <>
    <PageHeading eyebrow={staff ? "УПРАВЛЕНИЕ" : "ЛИЧНОЕ ПРОСТРАНСТВО"} title={staff ? "Все планы" : "Мои планы"} description={staff ? "Управляйте исполнителями и статусами." : "Следите за сроками и ходом выполнения."}>{!staff && <a href="/" className="button primary"><Icon name="plus" /> Новый план</a>}</PageHeading>
    <Alert>{error}</Alert>
    {!data && !error && <p>Загрузка планов…</p>}
    {data && <>
      <div className="stats">{data.statuses.map(value => <button className={"stat surface" + (status === value ? " active" : "")} key={value} onClick={() => setStatus(status === value ? "" : value)} aria-pressed={status === value}><Status value={value} /><strong>{data.plans.filter(plan => plan.status === value).length}</strong></button>)}</div>
      <div className="filter-bar plan-filters"><label>Поиск<div className="search-input"><Icon name="search" /><input type="search" value={search} placeholder={staff ? "Номер или исполнитель" : "Номер плана"} onChange={e => setSearch(e.target.value)} /></div></label><label>Статус<select value={status} onChange={e => setStatus(e.target.value)}><option value="">Все статусы</option>{data.statuses.map(value => <option key={value}>{value}</option>)}</select></label><button className="text-button" onClick={() => { setSearch(""); setStatus(""); }}>Сбросить</button></div>
      <p className="result-count">Найдено <strong>{plans.length}</strong> из {data.plans.length}</p>
      {!plans.length ? <Empty title={data.plans.length ? "Планы не найдены" : "Планов пока нет"}>{!staff && !data.plans.length && <a className="button primary" href="/">Собрать план</a>}</Empty> :
        <section className={"surface plan-table " + (staff ? "staff-plans" : "")}>
          <div className="plan-table-head"><span>План</span>{staff && <span>Исполнитель</span>}<span>Срок</span><span>Нагрузка</span><span>Статус</span><span /></div>
          {plans.map(plan => <button type="button" className="plan-row" key={plan.id} onClick={() => setSelected(plan.id)}><span><strong>№ {plan.id}</strong><small className="muted">{formatDate(plan.date)}</small></span>{staff && <span>{plan.username}</span>}<span>{formatDate(plan.due_date)}</span><strong>{formatMinutes(plan.total)}</strong><Status value={plan.status} /><Icon name="arrow" /></button>)}
        </section>}
      {selectedPlan && <PlanDetails key={selectedPlan.id} plan={selectedPlan} data={data} session={session} staff={staff} onClose={() => setSelected(null)} onSave={save} />}
    </>}
  </>;
}

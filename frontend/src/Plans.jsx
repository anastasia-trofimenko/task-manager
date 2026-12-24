import { useEffect, useState } from "react";
import { apiRequest, formatDate, formatMinutes } from "./api";
import { Alert, Modal, PageHeading, Status } from "./ui";

function PlanDetails({ plan, data, session, staff, onSave, onClose }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const canEdit = staff && session.canEditPlans;
  const canChange = staff && (canEdit || session.canChangeStatus);
  const allowedStatuses = data.statuses.filter(value => {
    if (plan.status === "Отменён") return value === "Отменён";
    return value !== "Отменён" || plan.status === "Новый";
  });

  async function update(url, method, body) {
    setPending(true);
    setError("");
    try {
      onSave(await apiRequest(url, method, session.csrfToken, body));
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  function save(event) {
    event.preventDefault();
    if (!canChange) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.status === "Отменён" && plan.status !== "Отменён") {
      if (!window.confirm("Отменить этот план?")) return;
    }
    update(`/api/plans/${plan.id}/`, "PATCH", values);
  }

  function cancel() {
    if (window.confirm(`Отменить план № ${plan.id}?`)) {
      update(`/api/plans/${plan.id}/cancel/`, "POST");
    }
  }

  return (
    <Modal title={`План № ${plan.id}`} pending={pending} onClose={onClose}>
      <form onSubmit={save}>
        {canEdit ? (
          <div className="form-grid">
            <label>
              Исполнитель
              <select name="user" defaultValue={plan.user}>
                {data.users.map(user => <option key={user.id} value={user.id}>{user.username}</option>)}
              </select>
            </label>
            <label>Дата создания<input type="date" name="date" defaultValue={plan.date} required /></label>
            <label>Срок<input type="date" name="due_date" defaultValue={plan.due_date} required /></label>
          </div>
        ) : (
          <div className="plan-info">
            {staff && <p>Исполнитель: {plan.username}</p>}
            <p>Дата создания: {formatDate(plan.date)}</p>
            <p>Срок: {formatDate(plan.due_date)}</p>
          </div>
        )}
        <p>Статус: <Status value={plan.status} /></p>
        <h3>Состав плана</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Задача</th><th>Количество</th><th>Время</th></tr></thead>
            <tbody>
              {plan.items.map(item => (
                <tr key={item.id}>
                  <td>{item.title}</td>
                  <td>{item.quantity}</td>
                  <td>{formatMinutes(item.minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <strong>Общая нагрузка: {formatMinutes(plan.total)}</strong>
        {canChange && (
          <label>
            Изменить статус
            <select name="status" defaultValue={plan.status}>
              {allowedStatuses.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
        )}
        <Alert>{error}</Alert>
        <div className="actions">
          <button type="button" disabled={pending} onClick={onClose}>Закрыть</button>
          {canChange && <button className="primary" disabled={pending}>Сохранить</button>}
          {!staff && plan.status === "Новый" && (
            <button type="button" className="danger" disabled={pending} onClick={cancel}>Отменить план</button>
          )}
        </div>
      </form>
    </Modal>
  );
}

export default function Plans({ session, staff = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const url = staff ? "/api/plans/manage/" : "/api/plans/my/";
    apiRequest(url, "GET", session.csrfToken, undefined, controller.signal)
      .then(setData)
      .catch(error => {
        if (error.name !== "AbortError") setError(error.message);
      });
    return () => controller.abort();
  }, [session.csrfToken, staff]);

  const query = search.trim().toLowerCase().replace(/^№\s*/, "");
  const plans = data?.plans.filter(plan => {
    const matchesSearch = String(plan.id).includes(query)
      || (staff && plan.username.toLowerCase().includes(query));
    return matchesSearch && (!status || plan.status === status);
  }) || [];
  const selectedPlan = data?.plans.find(plan => plan.id === selected);

  function save(updated) {
    setData(current => ({
      ...current,
      plans: current.plans.map(plan => plan.id === updated.id ? updated : plan),
    }));
    setSelected(null);
  }

  return (
    <>
      <PageHeading title={staff ? "Все планы" : "Мои планы"}>
        {!staff && <a className="button primary" href="/">Новый план</a>}
      </PageHeading>
      <Alert>{error}</Alert>
      {!data && !error && <p>Загрузка...</p>}
      {data && (
        <>
          <div className="filters plan-filters">
            <label>
              Поиск
              <input type="search" value={search} placeholder={staff ? "Номер или исполнитель" : "Номер плана"} onChange={event => setSearch(event.target.value)} />
            </label>
            <label>
              Статус
              <select value={status} onChange={event => setStatus(event.target.value)}>
                <option value="">Все статусы</option>
                {data.statuses.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
          </div>
          <p className="muted count">Найдено: {plans.length} из {data.plans.length}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>№</th>
                  {staff && <th>Исполнитель</th>}
                  <th>Дата</th><th>Срок</th><th>Время</th><th>Статус</th><th />
                </tr>
              </thead>
              <tbody>
                {plans.map(plan => (
                  <tr key={plan.id}>
                    <td>{plan.id}</td>
                    {staff && <td>{plan.username}</td>}
                    <td className="nowrap">{formatDate(plan.date)}</td>
                    <td className="nowrap">{formatDate(plan.due_date)}</td>
                    <td>{formatMinutes(plan.total)}</td>
                    <td><Status value={plan.status} /></td>
                    <td><button onClick={() => setSelected(plan.id)}>Открыть</button></td>
                  </tr>
                ))}
                {!plans.length && <tr><td colSpan={staff ? 7 : 6}>Планы не найдены.</td></tr>}
              </tbody>
            </table>
          </div>
          {selectedPlan && (
            <PlanDetails
              key={selectedPlan.id}
              plan={selectedPlan}
              data={data}
              session={session}
              staff={staff}
              onClose={() => setSelected(null)}
              onSave={save}
            />
          )}
        </>
      )}
    </>
  );
}

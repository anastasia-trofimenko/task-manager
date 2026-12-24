import { useEffect, useState } from "react";
import { apiRequest, formatMinutes, today } from "./api";
import { Alert, Empty, Icon, PageHeading } from "./ui";

export default function Draft({ session }) {
  const [draft, setDraft] = useState(null);
  const [dueDate, setDueDate] = useState(today);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [planId, setPlanId] = useState(null);

  useEffect(() => {
    apiRequest("/api/draft/", "GET", session.csrfToken).then(setDraft).catch(error => setError(error.message));
  }, [session.csrfToken]);

  async function update(url, method, body) {
    setPending(true); setError("");
    try {
      const data = await apiRequest(url, method, session.csrfToken, body);
      if (data.plan_id) { setPlanId(data.plan_id); setDraft({items: [], total: 0}); }
      else setDraft(data);
    } catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  return <>
    <PageHeading eyebrow="ПЛАНИРОВАНИЕ" title="Черновик плана" description="Настройте количество задач, оцените нагрузку и назначьте срок."><a className="button secondary" href="/">К каталогу</a></PageHeading>
    <Alert>{error}</Alert>
    {!draft && !error && <p>Загрузка черновика…</p>}
    {planId && <div className="success-panel" role="status"><Icon name="check" /><div><h2>План № {planId} опубликован</h2><p>Теперь отслеживайте его в истории.</p><a className="button primary" href="/plans">Мои планы</a></div></div>}
    {draft && !draft.items.length && !planId && <Empty title="Черновик пока пуст"><p>Добавьте подходящие шаблоны задач.</p><a className="button primary" href="/">Открыть каталог</a></Empty>}
    {draft?.items.length > 0 && <div className="draft-layout">
      <section className="surface draft-items"><h2>Состав плана <span className="muted">· {draft.items.length}</span></h2>
        {draft.items.map(item => <div className="draft-row" key={item.id}>
          <div><strong>{item.title}</strong><small className="muted">{formatMinutes(item.minutes)} за задачу · доступно {item.available}</small></div>
          <div className="quantity"><button disabled={pending || item.quantity === 1} aria-label={"Уменьшить: " + item.title} onClick={() => update(`/api/draft/${item.id}/`, "PATCH", {quantity: item.quantity - 1})}>−</button><strong>{item.quantity}</strong><button disabled={pending || item.quantity >= item.available} aria-label={"Увеличить: " + item.title} onClick={() => update(`/api/draft/${item.id}/`, "PATCH", {quantity: item.quantity + 1})}>+</button></div>
          <strong>{formatMinutes(item.amount)}</strong>
          <button className="danger-text text-button" disabled={pending} onClick={() => { if (window.confirm(`Удалить «${item.title}» из черновика?`)) update(`/api/draft/${item.id}/`, "DELETE"); }}>Удалить</button>
        </div>)}
      </section>
      <form className="surface summary" onSubmit={event => { event.preventDefault(); update("/api/plans/", "POST", {due_date: dueDate}); }}>
        <p className="eyebrow">ОБЩАЯ НАГРУЗКА</p><div className="big-number">{formatMinutes(draft.total)}</div>
        <p className="muted">{draft.items.reduce((sum, item) => sum + item.quantity, 0)} назначений</p>
        <label>Срок выполнения<input type="date" min={today()} value={dueDate} required onChange={e => setDueDate(e.target.value)} /></label>
        <button className="primary" disabled={pending}>{pending ? "Сохранение…" : "Опубликовать план"}</button>
        <p className="muted small">После публикации назначения резервируются, а черновик очищается.</p>
      </form>
    </div>}
  </>;
}

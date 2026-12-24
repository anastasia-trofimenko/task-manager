import { useEffect, useState } from "react";
import { apiRequest, formatMinutes } from "./api";
import { Alert, PageHeading } from "./ui";

export default function Draft({ session }) {
  const [draft, setDraft] = useState(null);
  const [dueDate, setDueDate] = useState(session.today);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [planId, setPlanId] = useState(null);

  useEffect(() => {
    apiRequest("/api/draft/", "GET", session.csrfToken)
      .then(setDraft)
      .catch(error => setError(error.message));
  }, [session.csrfToken]);

  async function update(url, method, body) {
    setPending(true);
    setError("");

    try {
      const data = await apiRequest(url, method, session.csrfToken, body);
      if (data.plan_id) {
        setPlanId(data.plan_id);
        setDraft({ items: [], total: 0 });
      } else {
        setDraft(data);
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  function changeQuantity(item, step) {
    update(`/api/draft/${item.id}/`, "PATCH", { quantity: item.quantity + step });
  }

  function removeItem(item) {
    if (window.confirm(`Удалить «${item.title}» из черновика?`)) {
      update(`/api/draft/${item.id}/`, "DELETE");
    }
  }

  function publish(event) {
    event.preventDefault();
    if (window.confirm("Опубликовать план?")) {
      update("/api/plans/", "POST", { due_date: dueDate });
    }
  }

  return (
    <>
      <PageHeading title="Черновик плана">
        <a href="/">К каталогу</a>
      </PageHeading>
      <Alert>{error}</Alert>
      {!draft && !error && <p>Загрузка...</p>}
      {planId && (
        <p className="success" role="status">
          План № {planId} опубликован. <a href="/plans">Мои планы</a>
        </p>
      )}
      {draft && !draft.items.length && !planId && <p>Черновик пуст.</p>}
      {draft?.items.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Задача</th><th>Время</th><th>Количество</th><th>Всего</th><th /></tr>
              </thead>
              <tbody>
                {draft.items.map(item => (
                  <tr key={item.id}>
                    <td><strong>{item.title}</strong><small>Доступно: {item.available}</small></td>
                    <td>{formatMinutes(item.minutes)}</td>
                    <td>
                      <div className="quantity">
                        <button disabled={pending || item.quantity === 1} onClick={() => changeQuantity(item, -1)} aria-label="Уменьшить количество">−</button>
                        <span>{item.quantity}</span>
                        <button disabled={pending || item.quantity >= item.available} onClick={() => changeQuantity(item, 1)} aria-label="Увеличить количество">+</button>
                      </div>
                    </td>
                    <td>{formatMinutes(item.amount)}</td>
                    <td><button disabled={pending} onClick={() => removeItem(item)}>Удалить</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="checkout" onSubmit={publish}>
            <strong>Общая нагрузка: {formatMinutes(draft.total)}</strong>
            <label>
              Срок выполнения
              <input type="date" min={session.today} value={dueDate} required onChange={event => setDueDate(event.target.value)} />
            </label>
            <button className="primary" disabled={pending}>
              {pending ? "Сохранение..." : "Опубликовать план"}
            </button>
          </form>
        </>
      )}
    </>
  );
}

export async function apiRequest(url, method = "GET", csrfToken, body, signal) {
  let response;
  try {
    response = await fetch(url, {
      method, signal,
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken || "" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Нет связи с сервером. Попробуйте ещё раз.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 403 || response.status === 401) {
      throw new Error("Нет доступа. Проверьте, под какой учётной записью вы вошли.");
    }
    if (response.status === 404) throw new Error("Запись не найдена или недоступна.");
    if (response.status === 400 && data) {
      throw new Error(data.detail || Object.values(data).flat().join(" ") || "Проверьте данные.");
    }
    throw new Error("Не удалось выполнить запрос.");
  }
  return data;
}

export function formatMinutes(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return [hours ? hours + " ч" : "", minutes || !hours ? minutes + " мин" : ""].filter(Boolean).join(" ");
}

export function formatDate(value) {
  return value.split("-").reverse().join(".");
}

export function today() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { apiRequest } from "./api";
import Catalog from "./Catalog";
import Draft from "./Draft";
import Plans from "./Plans";
import { Alert, Icon } from "./ui";
import "./style.css";

const titles = {"/": "Каталог", "/draft": "Черновик", "/plans": "Мои планы", "/admin": "Управление планами", "/login": "Вход", "/register": "Регистрация"};
function currentPage() { return location.pathname.replace(/\/$/, "") || "/"; }

function Auth({ register, onSubmit, pending, error }) {
  return <section className="auth surface">
    <div className="empty-icon"><Icon name="check" /></div>
    <h1>{register ? "Создать аккаунт" : "Добро пожаловать"}</h1>
    <p className="muted">{register ? "Начните планировать задачи." : "Войдите, чтобы открыть рабочее пространство."}</p>
    <form onSubmit={onSubmit}>
      <label>Логин<input name="username" autoComplete="username" required /></label>
      <label>Пароль<input type="password" name={register ? "password1" : "password"} autoComplete={register ? "new-password" : "current-password"} required /></label>
      {register && <><small className="muted">Не менее 8 символов; пароль не должен быть простым или только цифровым.</small><label>Повторите пароль<input name="password2" type="password" autoComplete="new-password" required /></label></>}
      <Alert>{error}</Alert>
      <button className="primary" disabled={pending}>{pending ? "Загрузка…" : register ? "Зарегистрироваться" : "Войти"}</button>
    </form>
    <p>{register ? <>Уже есть аккаунт? <a href="/login">Войти</a></> : <>Нет аккаунта? <a href="/register">Регистрация</a></>}</p>
  </section>;
}

function App() {
  const [page, setPage] = useState(currentPage);
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState("");
  const [pending, setPending] = useState(false);

  function go(path, replace = false) {
    if (path !== currentPage()) window.history[replace ? "replaceState" : "pushState"](null, "", path);
    setPage(path); setAuthError(""); window.scrollTo(0, 0);
  }

  async function loadSession() {
    const data = await apiRequest("/api/session/");
    setSession(data);
    return data;
  }

  useEffect(() => {
    loadSession().catch(error => setError(error.message));
    function restore() { setPage(currentPage()); setAuthError(""); }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    document.title = (titles[page] || titles["/"]) + " — Менеджер задач";
    if (!session) return;
    if (!titles[page] || (session.isStaff && ["/draft", "/plans"].includes(page)) || (session.username && page === "/admin" && !session.canViewPlans) || (session.username && ["/login", "/register"].includes(page))) go("/", true);
  }, [page, session]);

  function navigate(event) {
    const link = event.target.closest("a");
    if (!link || link.origin !== location.origin || !titles[link.pathname] || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (!pending) go(link.pathname);
  }

  async function authenticate(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true); setAuthError("");
    try {
      await apiRequest(page === "/register" ? "/api/register/" : "/api/login/", "POST", session.csrfToken, body);
      const data = await loadSession();
      go(page === "/admin" && data.canViewPlans ? "/admin" : ["/draft", "/plans"].includes(page) && !data.isStaff ? page : "/", true);
    } catch (error) { setAuthError(error.message); }
    finally { setPending(false); }
  }

  async function logout() {
    setPending(true); setError("");
    try { await apiRequest("/api/logout/", "POST", session.csrfToken); await loadSession(); go("/", true); }
    catch (error) { setError(error.message); }
    finally { setPending(false); }
  }

  const member = session?.username && !session.isStaff;
  const nav = [{path: "/", icon: "catalog", title: "Каталог задач"}];
  if (member) nav.push({path:"/draft",icon:"draft",title:"Черновик"}, {path:"/plans",icon:"plans",title:"Мои планы"});
  if (session?.canViewPlans) nav.push({path:"/admin",icon:"plans",title:"Все планы"});
  const needsLogin = session && !session.username && page !== "/";
  const role = session?.isStaff ? (session.canEditTasks ? "Администратор" : "Менеджер") : "Исполнитель";

  return <div className="app" onClick={navigate}>
    <aside className="sidebar">
      <a className="brand" href="/"><span className="brand-icon"><Icon name="check" /></span><span>Менеджер<span className="brand-sub">ЗАДАЧ</span></span></a>
      <span className="nav-label">РАБОЧЕЕ ПРОСТРАНСТВО</span>
      <nav>{nav.map(item => <a className={page === item.path ? "nav-link active" : "nav-link"} aria-current={page === item.path ? "page" : undefined} href={item.path} key={item.path}><Icon name={item.icon} />{item.title}</a>)}</nav>
      <div className="sidebar-bottom">
        {session?.username ? <><div className="account"><span className="avatar">{session.username[0].toUpperCase()}</span><div><strong>{session.username}</strong><small>{role}</small></div></div><button className="nav-link logout" disabled={pending} onClick={logout}><Icon name="logout" /> Выйти</button></> : <><a className="nav-link" href="/login">Войти</a><a className="nav-link" href="/register">Регистрация</a></>}
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><span>Рабочее пространство <span className="muted">/ {titles[page] || "Каталог"}</span></span><span className="topbar-tag"><span className="online-dot" />{session?.username ? role : "Гостевой режим"}</span></header>
      <main>
        <Alert>{error}</Alert>
        {!session && !error && <p>Загрузка…</p>}
        {session && <>
          {page === "/" && <Catalog key={session.username} session={session} />}
          {needsLogin && <Auth key={page} register={page === "/register"} onSubmit={authenticate} pending={pending} error={authError} />}
          {member && page === "/draft" && <Draft key={session.username} session={session} />}
          {member && page === "/plans" && <Plans key={"mine-" + session.username} session={session} />}
          {session.canViewPlans && page === "/admin" && <Plans key={"staff-" + session.username} session={session} staff />}
        </>}
      </main>
      <footer>Менеджер задач · Учебное рабочее пространство</footer>
    </div>
  </div>;
}

createRoot(document.getElementById("root")).render(<App />);

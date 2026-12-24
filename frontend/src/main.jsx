import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { apiRequest } from "./api";
import Catalog from "./Catalog";
import Draft from "./Draft";
import Plans from "./Plans";
import { Alert, Icon } from "./ui";
import "./style.css";

const titles = {
  "/": "Каталог задач",
  "/draft": "Черновик",
  "/plans": "Мои планы",
  "/admin": "Все планы",
  "/login": "Вход",
  "/register": "Регистрация",
};

function currentPage() {
  return location.pathname.replace(/\/$/, "") || "/";
}

function Auth({ register, onSubmit, pending, error }) {
  return (
    <section className="auth surface">
      <h1>{register ? "Регистрация" : "Вход"}</h1>
      <form onSubmit={onSubmit}>
        <label>
          Логин
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Пароль
          <input
            type="password"
            name={register ? "password1" : "password"}
            autoComplete={register ? "new-password" : "current-password"}
            required
          />
        </label>
        {register && (
          <>
            <small className="muted">
              Не менее 8 символов. Пароль не должен быть слишком простым.
            </small>
            <label>
              Повторите пароль
              <input name="password2" type="password" autoComplete="new-password" required />
            </label>
          </>
        )}
        <Alert>{error}</Alert>
        <button className="primary" disabled={pending}>
          {pending ? "Загрузка…" : register ? "Зарегистрироваться" : "Войти"}
        </button>
      </form>
      <p>
        {register ? (
          <>Уже есть аккаунт? <a href="/login">Войти</a></>
        ) : (
          <>Нет аккаунта? <a href="/register">Регистрация</a></>
        )}
      </p>
    </section>
  );
}

function Sidebar({ session, page, pending, onLogout }) {
  const nav = [{ path: "/", icon: "catalog", title: "Каталог задач" }];

  if (session?.username && !session.isStaff) {
    nav.push(
      { path: "/draft", icon: "draft", title: "Черновик" },
      { path: "/plans", icon: "plans", title: "Мои планы" },
    );
  }
  if (session?.canViewPlans) {
    nav.push({ path: "/admin", icon: "plans", title: "Все планы" });
  }

  const role = session?.isStaff
    ? session.canEditTasks ? "Администратор" : "Менеджер"
    : "Исполнитель";

  return (
    <aside className="sidebar">
      <a className="brand" href="/">
        <span className="brand-icon"><Icon name="check" /></span>
        <span>Менеджер задач</span>
      </a>
      <nav aria-label="Основное меню">
        {nav.map(item => (
          <a
            className={page === item.path ? "nav-link active" : "nav-link"}
            aria-current={page === item.path ? "page" : undefined}
            href={item.path}
            key={item.path}
          >
            <Icon name={item.icon} />
            {item.title}
          </a>
        ))}
      </nav>
      <div className="sidebar-bottom">
        {session?.username ? (
          <>
            <div className="account">
              <span className="avatar">{session.username[0].toUpperCase()}</span>
              <div><strong>{session.username}</strong><small>{role}</small></div>
            </div>
            <button className="nav-link logout" disabled={pending} onClick={onLogout}>
              <Icon name="logout" /> Выйти
            </button>
          </>
        ) : (
          <>
            <a className="nav-link" href="/login">Войти</a>
            <a className="nav-link" href="/register">Регистрация</a>
          </>
        )}
      </div>
    </aside>
  );
}

function App() {
  const [page, setPage] = useState(currentPage);
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState("");
  const [pending, setPending] = useState(false);

  function go(path, replace = false) {
    if (path !== currentPage()) {
      window.history[replace ? "replaceState" : "pushState"](null, "", path);
    }
    setPage(path);
    setAuthError("");
    window.scrollTo(0, 0);
  }

  async function loadSession() {
    const data = await apiRequest("/api/session/");
    setSession(data);
    return data;
  }

  useEffect(() => {
    loadSession().catch(error => setError(error.message));

    function restore() {
      setPage(currentPage());
      setAuthError("");
    }

    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    document.title = (titles[page] || titles["/"]) + " — Менеджер задач";
    if (!session) return;

    const invalidPage = !Object.hasOwn(titles, page);
    const staffOnMemberPage = session.isStaff && ["/draft", "/plans"].includes(page);
    const forbiddenAdmin = session.username && page === "/admin" && !session.canViewPlans;
    const alreadyLoggedIn = session.username && ["/login", "/register"].includes(page);

    if (invalidPage || staffOnMemberPage || forbiddenAdmin || alreadyLoggedIn) {
      go("/", true);
    }
  }, [page, session]);

  function navigate(event) {
    const link = event.target.closest("a");
    if (!link || link.origin !== location.origin || !Object.hasOwn(titles, link.pathname)) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;

    event.preventDefault();
    if (!pending) go(link.pathname);
  }

  async function authenticate(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setAuthError("");

    try {
      const url = page === "/register" ? "/api/register/" : "/api/login/";
      await apiRequest(url, "POST", session.csrfToken, body);
      const data = await loadSession();

      if (page === "/admin" && data.canViewPlans) {
        go("/admin", true);
      } else if (["/draft", "/plans"].includes(page) && !data.isStaff) {
        go(page, true);
      } else {
        go("/", true);
      }
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setPending(false);
    }
  }

  async function logout() {
    setPending(true);
    setError("");

    try {
      await apiRequest("/api/logout/", "POST", session.csrfToken);
      await loadSession();
      go("/", true);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  const member = session?.username && !session.isStaff;
  const needsLogin = session && !session.username && page !== "/";

  return (
    <div className="app" onClick={navigate}>
      <Sidebar session={session} page={page} pending={pending} onLogout={logout} />
      <div className="workspace">
        <main>
          <Alert>{error}</Alert>
          {!session && !error && <p>Загрузка…</p>}
          {session && (
            <>
              {page === "/" && <Catalog key={session.username} session={session} />}
              {needsLogin && (
                <Auth
                  key={page}
                  register={page === "/register"}
                  onSubmit={authenticate}
                  pending={pending}
                  error={authError}
                />
              )}
              {member && page === "/draft" && <Draft key={session.username} session={session} />}
              {member && page === "/plans" && <Plans key={"mine-" + session.username} session={session} />}
              {session.canViewPlans && page === "/admin" && (
                <Plans key={"staff-" + session.username} session={session} staff />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);

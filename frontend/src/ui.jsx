import { useEffect, useRef } from "react";

export function Icon({ name }) {
  const paths = {
    catalog: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    draft: "M8 4H6a2 2 0 0 0-2 2v14h16V6a2 2 0 0 0-2-2h-2 M8 2h8v4H8z M8 11h8 M8 15h8",
    plans: "M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1",
    check: "m5 12 4 4L19 6",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2",
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16 M17 17l4 4",
    arrow: "m9 18 6-6-6-6",
    plus: "M12 5v14 M5 12h14",
    logout: "M10 17l5-5-5-5 M15 12H3 M15 3h6v18h-6",
    close: "m6 6 12 12 M18 6 6 18",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function Status({ value }) {
  return <span className="status-pill" data-status={value}>{value}</span>;
}

export function Priority({ value }) {
  return <span className="priority-pill" data-priority={value}>{value}</span>;
}

export function PageHeading({ eyebrow, title, description, children }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="muted">{description}</p></div>{children}</div>;
}

export function Empty({ title, children }) {
  return <div className="empty"><div className="empty-icon"><Icon name="draft" /></div><h3>{title}</h3>{children}</div>;
}

export function Alert({ children }) {
  return children ? <p className="alert" role="alert">{children}</p> : null;
}

export function Modal({ title, pending, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={event => { event.preventDefault(); if (!pending) onClose(); }}>
    <div className="modal-header"><h2 id="modal-title">{title}</h2><button type="button" className="icon-button" aria-label="Закрыть" disabled={pending} onClick={onClose}><Icon name="close" /></button></div>
    {children}
  </dialog>;
}

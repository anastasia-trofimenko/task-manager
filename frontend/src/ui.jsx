import { useEffect, useRef } from "react";

export function Status({ value }) {
  return <span className="status" data-status={value}>{value}</span>;
}

export function PageHeading({ title, children }) {
  return (
    <div className="page-heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Alert({ children }) {
  return children ? <p className="alert" role="alert">{children}</p> : null;
}

export function Modal({ title, pending, onClose, children }) {
  const dialog = useRef(null);

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  function handleCancel(event) {
    event.preventDefault();
    if (!pending) onClose();
  }

  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={handleCancel}>
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}

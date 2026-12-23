import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { FaTimes } from "react-icons/fa";

const WIDTHS = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-lg", xl: "max-w-2xl" };

/**
 * Window with a title, a scrolling body and an optional row of buttons.
 * Set `dismissible` only where closing by accident loses nothing: it adds Escape and click-outside.
 */
const Dialog = ({ title, subtitle, onClose, children, footer, size = "md", dismissible = false }) => {
  useEffect(() => {
    if (!dismissible) return undefined;
    const closeOnEscape = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [dismissible, onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-base-100 text-base-content shadow-xl sm:rounded-2xl ${WIDTHS[size]}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-base-content/60">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-circle btn-sm -mr-1.5" aria-label="Close">
            <FaTimes />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-base-300 px-5 py-3">{footer}</div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Dialog;

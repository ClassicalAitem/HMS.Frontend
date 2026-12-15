import React from 'react';
import { createPortal } from 'react-dom';
import { IoCloseCircleOutline } from 'react-icons/io5';
import { FaInfoCircle } from 'react-icons/fa';

const AlertModal = ({ isOpen, message, title = 'Notice', onClose }) => {
  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-modal-title"
        aria-describedby="alert-modal-message"
        className="card w-full max-w-md bg-base-100 shadow-2xl"
      >
        <div className="card-body p-6">
          <div className="mb-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FaInfoCircle className="shrink-0 text-xl text-primary" />
              <h2 id="alert-modal-title" className="text-lg font-semibold text-base-content">
                {title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="text-base-content/50 transition-colors hover:text-base-content"
            >
              <IoCloseCircleOutline size={24} />
            </button>
          </div>
          <p id="alert-modal-message" className="whitespace-pre-wrap text-sm text-base-content/70">
            {message}
          </p>
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={onClose} className="btn btn-primary">
              OK
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AlertModal;

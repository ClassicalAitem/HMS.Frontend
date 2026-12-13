import React from 'react';
import { createPortal } from 'react-dom';
import { IoCloseCircleOutline } from "react-icons/io5";

const ConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  children,
  isSubmitting = false,
  wide = false,
}) => {
  if (!isOpen) return null;

  return createPortal(
    <div className="flex fixed inset-0 z-50 justify-center items-center backdrop-blur-sm bg-black/70" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      <div className={`mx-4 w-full ${wide ? 'max-w-3xl' : 'max-w-md'} shadow-xl card bg-white`}>
        <div className="max-h-[90vh] overflow-y-auto p-6 card-body">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg leading-6 font-medium text-gray-900" id="modal-title">
              {title}
            </h3>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-500">
              <IoCloseCircleOutline size={24} />
            </button>
          </div>
          
          <div className="mt-2">
            <p className="text-sm text-gray-500">
              {message}
            </p>
            {children && <div className="mt-4">{children}</div>}
          </div>

          <div className="flex gap-3 mt-6 justify-end">
            <button
              type="button"
              className="px-4 py-2 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-md text-sm font-medium focus:outline-none"
              onClick={onClose}
              disabled={isSubmitting}
            >
              {cancelText}
            </button>
            <button
              type="button"
              className="px-4 py-2 bg-[#00943C] text-white hover:bg-[#007a31] rounded-md text-sm font-medium focus:outline-none"
              onClick={onConfirm}
              disabled={isSubmitting}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmationModal;
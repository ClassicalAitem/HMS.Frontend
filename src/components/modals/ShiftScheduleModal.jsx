import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FaCalendarAlt, FaTimes } from 'react-icons/fa';
import MyShiftsPanel from '@/components/rota/MyShiftsPanel';

/**
 * Quick view of the shifts and times set for the signed-in staff member.
 * Opened from the account menu or with Ctrl+S (wired in GlobalShortcutManager).
 */
const ShiftScheduleModal = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      const key = (e.key || '').toLowerCase();
      if (key === 'escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div className="flex fixed inset-0 z-50 justify-center items-center w-[100vw] p-4">
      {/* Backdrop */}
      <div className="fixed inset-0 w-[100vw] bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-3xl shadow-xl card bg-base-100">
        <div className="p-5 sm:p-6 card-body space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-base-200 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <FaCalendarAlt className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-base-content">Shifts</h2>
                <p className="text-xs text-base-content/60">Your shifts, and everyone in your role.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm btn-circle"
              aria-label="Close"
            >
              <FaTimes className="w-4 h-4" />
            </button>
          </div>

          <MyShiftsPanel />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ShiftScheduleModal;

import React, { useState } from 'react';
import { updateDependantStatus } from '@/services/api/dependantAPI';
import { FaUserMd } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { updatePatientStatus } from '@/services/api/patientsAPI';
import { PATIENT_STATUS } from '@/constants/patientStatus';

const SendToNurseModal = ({
  isOpen,
  onClose,
  patientName,
  patientId,
  dependantId = null,
  onSentSuccessfully
}) => {
  const [isSending, setIsSending] = useState(false);

  if (!isOpen) return null;

  const handleSend = async () => {
    try {
      setIsSending(true);
      const status = { status: PATIENT_STATUS.AWAITING_ADMISSION };
      const statusPromise = dependantId
        ? updateDependantStatus(dependantId, status)
        : updatePatientStatus(patientId, status);
      
      toast.promise(statusPromise, {
        loading: 'Sending patient for admission review...',
        success: 'Patient sent for admission review!',
        error: (err) => err?.response?.data?.message || 'Failed to send patient for admission review'
      });
      
      await statusPromise;
      
      if (onSentSuccessfully) {
        onSentSuccessfully();
      }
      
      onClose();
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to send for admission review');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      <div className="bg-base-100 rounded-xl shadow-2xl w-full max-w-sm p-6">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="bg-info/10 p-2 rounded-full text-info">
            <FaUserMd className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-bold text-base-content">Send for Admission Review</h2>
        </div>

        {/* Content */}
        <p className="text-sm text-base-content/70 mb-6">
          Send <span className="font-semibold">{patientName}</span> to the nursing admission dashboard for ward and bed review?
        </p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            className="btn btn-ghost flex-1"
            onClick={onClose}
            disabled={isSending}
          >
            Cancel
          </button>
          <button
            className="btn btn-info flex-1"
            onClick={handleSend}
            disabled={isSending}
          >
            {isSending ? (
              <span className="loading loading-spinner loading-sm"></span>
            ) : (
              'Send for Review'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SendToNurseModal;
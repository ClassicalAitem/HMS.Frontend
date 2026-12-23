import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaCheckCircle, FaPaperclip, FaTimes } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { createTicket, uploadTicketAttachment } from '@/services/api/ticketAPI';
import { getDiagnosticsSnapshot } from '@/utils/diagnostics';
import Dialog from '@/components/common/Dialog';
import { TICKET_CATEGORIES, TICKET_PRIORITIES, getCategory, getPriority } from './ticketMeta';

const QuickReportModal = ({ isOpen, onClose, onSuccess }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('software_bug');
  const [priority, setPriority] = useState('medium');
  const [includeRoute, setIncludeRoute] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState(null);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be under 10MB');
      return;
    }

    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setFilePreview(reader.result);
      reader.readAsDataURL(file);
    } else {
      setFilePreview(null);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setCategory('software_bug');
    setPriority('medium');
    setSelectedFile(null);
    setFilePreview(null);
    setCreatedTicket(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.error('Please enter a title and description');
      return;
    }

    setIsSubmitting(true);
    try {
      const attachments = [];

      // If file selected, upload first
      if (selectedFile) {
        try {
          const uploadRes = await uploadTicketAttachment(selectedFile);
          if (uploadRes?.data) {
            attachments.push(uploadRes.data);
          }
        } catch (uploadErr) {
          console.error('File upload error:', uploadErr);
          toast.error('File attachment failed to upload, continuing without attachment');
        }
      }

      // Auto-capture technical diagnostics (failed API calls, console errors, environment)
      const diagnostics = getDiagnosticsSnapshot();

      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        currentRoute: includeRoute ? location.pathname : null,
        attachments,
        diagnostics,
      };

      const res = await createTicket(payload);
      const ticket = res?.data || res;
      setCreatedTicket(ticket);
      toast.success('Ticket sent');
      if (onSuccess) onSuccess(ticket);
    } catch (err) {
      console.error('Failed to submit ticket:', err);
      const message = err.response?.data?.error || err.message || 'Failed to submit ticket';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdTicket) {
    return (
      <Dialog title="Ticket sent" onClose={handleClose}>
        <div className="flex flex-col items-center py-4 text-center">
          <FaCheckCircle className="text-4xl text-success" />
          <p className="mt-3 text-lg font-semibold">{createdTicket.ticketNumber}</p>
          <p className="mt-1 text-sm text-base-content/60">The support team has it. You will see their reply on the ticket.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleClose();
                navigate(`/tickets/${createdTicket.id}`);
              }}
              className="btn btn-primary btn-sm"
            >
              View ticket
            </button>
            <button
              type="button"
              onClick={() => {
                handleClose();
                navigate('/tickets');
              }}
              className="btn btn-outline btn-sm"
            >
              All tickets
            </button>
            <button type="button" onClick={resetForm} className="btn btn-ghost btn-sm">
              Report another
            </button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Report a problem"
      size="xl"
      onClose={handleClose}
      footer={
        <>
          <button type="button" onClick={handleClose} disabled={isSubmitting} className="btn btn-ghost btn-sm">
            Cancel
          </button>
          <button
            type="submit"
            form="report-form"
            disabled={isSubmitting || !title.trim() || !description.trim()}
            className="btn btn-primary btn-sm"
          >
            {isSubmitting ? 'Sending...' : 'Send ticket'}
          </button>
        </>
      }
    >
      <form id="report-form" onSubmit={handleSubmit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">What is it about?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TICKET_CATEGORIES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={category === id}
                onClick={() => setCategory(id)}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                  category === id
                    ? 'border-primary bg-primary/10 font-medium text-primary'
                    : 'border-base-300 hover:bg-base-200'
                }`}
              >
                <Icon className="shrink-0" />
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-base-content/60">{getCategory(category).hint}</p>
        </fieldset>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Title</span>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="For example, I cannot save a prescription"
            className="input w-full"
            maxLength={255}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">What happened?</span>
          <textarea
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What were you doing, and what did you see?"
            className="textarea w-full"
          />
        </label>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">How urgent is it?</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-base-200 p-1 min-[360px]:grid-cols-4">
            {TICKET_PRIORITIES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={priority === id}
                onClick={() => setPriority(id)}
                className={`rounded-lg px-1 py-2 text-sm transition-colors ${
                  priority === id
                    ? `bg-base-100 font-semibold shadow-sm ${id === 'critical' ? 'text-error' : ''}`
                    : 'text-base-content/70 hover:text-base-content'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-base-content/60">{getPriority(priority).hint}</p>
        </fieldset>

        <div>
          <span className="mb-1 block text-sm font-medium">
            Screenshot or file <span className="font-normal text-base-content/60">(optional)</span>
          </span>
          {selectedFile ? (
            <div className="flex items-center gap-3 rounded-xl border border-base-300 p-2.5">
              {filePreview ? (
                <img src={filePreview} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <FaPaperclip className="ml-1.5 shrink-0 text-base-content/60" />
              )}
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{selectedFile.name}</p>
                <p className="text-base-content/60">{(selectedFile.size / 1024).toFixed(0)} KB</p>
              </div>
              <button type="button" onClick={removeFile} className="btn btn-ghost btn-circle btn-sm" aria-label="Remove file">
                <FaTimes />
              </button>
            </div>
          ) : (
            <label className="relative flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-base-content/30 px-3 py-3 text-sm transition-colors focus-within:border-primary hover:bg-base-200">
              <FaPaperclip className="text-base-content/60" />
              <span>
                Choose a file <span className="text-base-content/60">(picture or PDF, up to 10 MB)</span>
              </span>
              <input type="file" onChange={handleFileChange} accept="image/*,application/pdf" className="sr-only" />
            </label>
          )}
        </div>

        <div>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={includeRoute}
              onChange={(e) => setIncludeRoute(e.target.checked)}
              className="checkbox checkbox-primary checkbox-sm"
            />
            Say which page I am on
          </label>
          <p className="mt-1.5 text-sm text-base-content/60">
            Recent errors and your browser details are sent along to help us fix it.
          </p>
        </div>
      </form>
    </Dialog>
  );
};

export default QuickReportModal;

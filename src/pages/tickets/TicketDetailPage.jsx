import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import {
  getTicketById,
  updateTicket,
  addTicketComment,
  uploadTicketAttachment,
  getAttachmentUrl,
} from '@/services/api/ticketAPI';
import supportAPI from '@/services/api/supportAPI';
import KolakLoader from '@/components/common/KolakLoader';
import toast from 'react-hot-toast';
import Dialog from '@/components/common/Dialog';
import { TicketPriority, TicketStatus } from '@/components/ticket/TicketLabels';
import { TICKET_STATUSES, formatDateTime, getCategory, getStatus, personName } from '@/components/ticket/ticketMeta';
import { readableRole } from '@/utils/chatView';
import { FaArrowLeft, FaCheckCircle, FaCheck, FaCopy, FaLock, FaPaperclip, FaTimes } from 'react-icons/fa';

const SUPPORT_ROLES = ['super-admin', 'developer', 'it-support'];
const isSupportStaff = (person) =>
  SUPPORT_ROLES.includes(person?.role) || SUPPORT_ROLES.includes(person?.accountType);

const Card = ({ title, action, children, className = '' }) => (
  <section className={`rounded-2xl border border-base-300 bg-base-100 p-4 sm:p-5 ${className}`}>
    {title && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);

const Detail = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 py-2.5">
    <dt className="shrink-0 text-base-content/60">{label}</dt>
    <dd className="min-w-0 text-right">{children}</dd>
  </div>
);

const Person = ({ person }) => (
  <>
    <span className="block font-medium capitalize">{personName(person)}</span>
    <span className="block text-base-content/60">{readableRole(person?.role || person?.accountType)}</span>
    {person?.email && <span className="block break-all text-base-content/60">{person.email}</span>}
  </>
);

const Attachment = ({ file }) => {
  const url = getAttachmentUrl(file.id);
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex w-40 flex-col overflow-hidden rounded-xl border border-base-300 text-sm transition-colors hover:bg-base-200"
    >
      {file.mimetype?.startsWith('image/') ? (
        <img src={url} alt="" className="h-24 w-full object-cover" />
      ) : (
        <span className="flex h-24 items-center justify-center bg-base-200 text-xl text-base-content/50">
          <FaPaperclip />
        </span>
      )}
      <span className="truncate px-2.5 py-2">{file.name}</span>
    </a>
  );
};

const CodeBlock = ({ children }) => (
  <pre className="mt-2 max-h-52 overflow-auto rounded-lg bg-neutral p-3 font-mono text-xs leading-relaxed text-neutral-content">
    {children}
  </pre>
);

const TicketDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const commentsEndRef = useRef(null);

  const isAdmin = isSupportStaff(user);

  const [ticket, setTicket] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('discussion'); // 'discussion' | 'diagnostics'

  // Clipboard feedbacks
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedRoute, setCopiedRoute] = useState(false);

  // New Comment State
  const [commentText, setCommentText] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [commentFile, setCommentFile] = useState(null);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  // Admin Resolution State
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Server Logs State
  const [serverLogs, setServerLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [hasFetchedLogs, setHasFetchedLogs] = useState(false);
  const [logLevelFilter, setLogLevelFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [isCopiedLogs, setIsCopiedLogs] = useState(false);

  const fetchTicket = useCallback(async () => {
    try {
      const res = await getTicketById(id);
      if (res?.data) {
        setTicket(res.data);
      }
    } catch (err) {
      console.error('Failed to load ticket details:', err);
      toast.error(err.response?.data?.error || 'Failed to load ticket');
      navigate('/tickets');
    } finally {
      setIsLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    fetchTicket();
  }, [fetchTicket]);

  const handleStatusChange = async (newStatus) => {
    if (newStatus === 'resolved') {
      setIsResolveModalOpen(true);
      return;
    }

    setIsUpdatingStatus(true);
    try {
      await updateTicket(id, { status: newStatus });
      toast.success(`Status changed to ${getStatus(newStatus).label}`);
      fetchTicket();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAssignToMe = async () => {
    if (!user?.id) return;
    setIsUpdatingStatus(true);
    try {
      await updateTicket(id, { assignedToUserId: user.id });
      toast.success('Ticket assigned to you');
      fetchTicket();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to assign ticket');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCopyTicketCode = () => {
    if (!ticket?.ticketNumber) return;
    navigator.clipboard.writeText(ticket.ticketNumber);
    setCopiedCode(true);
    toast.success('Ticket number copied');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyRoute = () => {
    if (!ticket?.currentRoute) return;
    navigator.clipboard.writeText(ticket.currentRoute);
    setCopiedRoute(true);
    toast.success('Page address copied');
    setTimeout(() => setCopiedRoute(false), 2000);
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!resolutionNotes.trim()) {
      toast.error('Write how it was fixed');
      return;
    }

    setIsUpdatingStatus(true);
    try {
      await updateTicket(id, {
        status: 'resolved',
        resolutionNotes: resolutionNotes.trim(),
      });
      toast.success('Ticket marked as resolved');
      setIsResolveModalOpen(false);
      fetchTicket();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to resolve ticket');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() && !commentFile) return;

    setIsSubmittingComment(true);
    try {
      const attachments = [];
      if (commentFile) {
        const uploadRes = await uploadTicketAttachment(commentFile);
        if (uploadRes?.data) {
          attachments.push(uploadRes.data);
        }
      }

      await addTicketComment(id, {
        message: commentText.trim(),
        isInternal: isAdmin ? isInternal : false,
        attachments,
      });

      setCommentText('');
      setCommentFile(null);
      setIsInternal(false);
      toast.success('Reply sent');
      await fetchTicket();

      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not send the reply');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Fetch Winston server logs around ticket creation time
  const handleFetchServerLogs = async () => {
    if (!ticket?.createdAt) return;
    setIsLoadingLogs(true);
    try {
      const res = await supportAPI.getLogs({
        aroundTime: ticket.createdAt,
        windowMinutes: 5,
        limit: 150,
      });
      if (res?.data?.entries) {
        setServerLogs(res.data.entries);
        setHasFetchedLogs(true);
        toast.success(`${res.data.entries.length} log lines found`);
      }
    } catch (err) {
      console.error('Failed to fetch server logs:', err);
      toast.error(err.response?.data?.error || 'Failed to fetch server logs');
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleCopyLogs = () => {
    if (!serverLogs.length) return;
    const text = serverLogs.map((l) => `${l.timestamp} | ${l.level} | ${l.message}`).join('\n');
    navigator.clipboard.writeText(text);
    setIsCopiedLogs(true);
    toast.success('Logs copied');
    setTimeout(() => setIsCopiedLogs(false), 2000);
  };

  if (isLoading) {
    return (
      <RoleBasedLayout>
        <div className="flex justify-center py-32">
          <KolakLoader />
        </div>
      </RoleBasedLayout>
    );
  }

  if (!ticket) return null;

  const isReporter = ticket.reportedByUserId === user?.id;

  const diagnostics = ticket.diagnostics;
  const failedRequests = diagnostics?.failedRequests || [];
  const consoleErrors = diagnostics?.consoleErrors || [];
  const clientEnv = diagnostics?.client;
  const totalErrorsCount = failedRequests.length + consoleErrors.length;

  // Filter server logs
  const filteredServerLogs = serverLogs.filter((log) => {
    if (logLevelFilter !== 'ALL' && log.level !== logLevelFilter) return false;
    if (logSearch.trim()) {
      const q = logSearch.toLowerCase();
      return log.message.toLowerCase().includes(q) || log.timestamp.toLowerCase().includes(q);
    }
    return true;
  });

  const replies = ticket.comments || [];
  const canClose = !isAdmin && isReporter && ticket.status !== 'closed';

  return (
    <RoleBasedLayout>
      <div className="mx-auto w-full max-w-7xl space-y-4 pb-20 sm:space-y-5">
        <button type="button" onClick={() => navigate('/tickets')} className="btn btn-ghost btn-sm -ml-2">
          <FaArrowLeft className="text-xs" /> All tickets
        </button>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold [overflow-wrap:anywhere] sm:text-2xl">{ticket.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <TicketStatus status={ticket.status} />
              <TicketPriority priority={ticket.priority} />
              <button
                type="button"
                onClick={handleCopyTicketCode}
                title="Copy ticket number"
                className="inline-flex items-center gap-1.5 text-base-content/60 hover:text-base-content"
              >
                {ticket.ticketNumber}
                {copiedCode ? <FaCheck className="text-xs text-success" /> : <FaCopy className="text-xs" />}
              </button>
            </div>
          </div>

          {isAdmin && (
            <label className="flex shrink-0 items-center gap-2 text-sm">
              Status
              <select
                value={ticket.status}
                disabled={isUpdatingStatus}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="select select-sm w-44"
              >
                {TICKET_STATUSES.map(({ id: value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canClose && (
            <button
              type="button"
              onClick={() => handleStatusChange('closed')}
              disabled={isUpdatingStatus}
              className="btn btn-outline btn-sm shrink-0 self-start"
            >
              <FaCheck className="text-xs" /> It is fixed, close ticket
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-3">
          <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-2">
            <Card title="What happened">
              <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{ticket.description}</p>
              {ticket.attachments?.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {ticket.attachments.map((file) => (
                    <Attachment key={file.id} file={file} />
                  ))}
                </div>
              )}
            </Card>

            {ticket.resolutionNotes && (
              <section className="rounded-2xl border border-success/40 bg-success/10 p-4 sm:p-5">
                <h2 className="flex items-center gap-2 font-semibold">
                  <FaCheckCircle className="text-success" /> How it was fixed
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
                  {ticket.resolutionNotes}
                </p>
                {ticket.resolvedAt && (
                  <p className="mt-2 text-sm text-base-content/60">{formatDateTime(ticket.resolvedAt)}</p>
                )}
              </section>
            )}

            {isAdmin && (
              <div className="flex gap-6 border-b border-base-300 text-sm" role="tablist" aria-label="Ticket sections">
                {[
                  { value: 'discussion', label: `Replies (${replies.length})` },
                  {
                    value: 'diagnostics',
                    label: `Technical details${totalErrorsCount > 0 ? ` (${totalErrorsCount} ${totalErrorsCount === 1 ? 'error' : 'errors'})` : ''}`,
                  },
                ].map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === value}
                    onClick={() => setActiveTab(value)}
                    className={`-mb-px border-b-2 px-1 pb-2.5 transition-colors ${
                      activeTab === value
                        ? 'border-primary font-semibold text-primary'
                        : 'border-transparent text-base-content/60 hover:text-base-content'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'discussion' && (
              <Card title={isAdmin ? undefined : `Replies (${replies.length})`}>
                {replies.length === 0 ? (
                  <p className="py-6 text-center text-sm text-base-content/60">No replies yet.</p>
                ) : (
                  <ul className="space-y-4">
                    {replies.map((c) => {
                      const isMine = c.userId === user?.id;
                      const look = c.isInternal
                        ? 'border border-warning bg-warning/15'
                        : isMine
                          ? 'bg-primary text-primary-content'
                          : 'bg-base-200';
                      return (
                        <li key={c.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                          <p className="mb-1 flex flex-wrap items-center gap-x-1.5 px-1 text-xs text-base-content/60">
                            <span className="font-semibold capitalize text-base-content/80">
                              {isMine ? 'You' : personName(c.user)}
                            </span>
                            {!isMine && isSupportStaff(c.user) && <span>Support team</span>}
                            <span>{formatDateTime(c.createdAt)}</span>
                          </p>
                          <div
                            className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm sm:max-w-[80%] ${look} ${
                              isMine ? 'rounded-br-md' : 'rounded-bl-md'
                            }`}
                          >
                            {c.isInternal && (
                              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
                                <FaLock /> Internal note
                              </p>
                            )}
                            <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{c.message}</p>
                            {c.attachments?.length > 0 && (
                              <div className="mt-2 space-y-1">
                                {c.attachments.map((file) => (
                                  <a
                                    key={file.id}
                                    href={getAttachmentUrl(file.id)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center gap-1.5 underline underline-offset-2"
                                  >
                                    <FaPaperclip className="shrink-0 text-xs" />
                                    <span className="break-all">{file.name}</span>
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div ref={commentsEndRef} />

                {ticket.status === 'closed' ? (
                  <p className="mt-5 border-t border-base-300 pt-4 text-center text-sm text-base-content/60">
                    This ticket is closed. Send a new ticket if the problem comes back.
                  </p>
                ) : (
                  <form
                    onSubmit={handleAddComment}
                    className="mt-5 rounded-xl border border-base-300 focus-within:border-primary"
                  >
                    <textarea
                      rows={3}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write a reply"
                      aria-label="Write a reply"
                      className="block w-full resize-y bg-transparent px-3.5 pt-2.5 text-sm outline-none focus-visible:outline-none"
                    />
                    {commentFile && (
                      <p className="mx-3 mb-1 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-lg bg-base-200 py-1 pl-2.5 pr-1 text-sm">
                        <FaPaperclip className="shrink-0 text-xs" />
                        <span className="truncate">{commentFile.name}</span>
                        <button
                          type="button"
                          onClick={() => setCommentFile(null)}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-base-300"
                          aria-label="Remove file"
                        >
                          <FaTimes className="text-xs" />
                        </button>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 p-1.5">
                      <label className="btn btn-ghost btn-sm relative font-normal">
                        <FaPaperclip /> Attach file
                        <input
                          type="file"
                          onChange={(e) => {
                            setCommentFile(e.target.files?.[0] || null);
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                      {isAdmin && (
                        <label className="flex cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={isInternal}
                            onChange={(e) => setIsInternal(e.target.checked)}
                            className="checkbox checkbox-warning checkbox-sm"
                          />
                          Internal note
                        </label>
                      )}
                      <button
                        type="submit"
                        disabled={isSubmittingComment || (!commentText.trim() && !commentFile)}
                        className="btn btn-primary btn-sm ml-auto"
                      >
                        {isSubmittingComment ? 'Sending...' : 'Send'}
                      </button>
                    </div>
                  </form>
                )}
              </Card>
            )}

            {isAdmin && activeTab === 'diagnostics' && (
              <>
                <Card
                  title="Computer and browser"
                  action={
                    diagnostics?.capturedAt && (
                      <span className="text-sm text-base-content/60">{formatDateTime(diagnostics.capturedAt)}</span>
                    )
                  }
                >
                  {clientEnv ? (
                    <dl className="divide-y divide-base-200 text-sm">
                      <Detail label="Browser">
                        <span className="break-words">{clientEnv.userAgent}</span>
                      </Detail>
                      <Detail label="Screen">{clientEnv.screen}</Detail>
                      <Detail label="Window">{clientEnv.viewport}</Detail>
                      <Detail label="Time zone">{clientEnv.timeZone || 'Unknown'}</Detail>
                      <Detail label="Internet">{clientEnv.online ? 'Connected' : 'Offline'}</Detail>
                    </dl>
                  ) : (
                    <p className="text-sm text-base-content/60">Nothing was recorded for this ticket.</p>
                  )}
                </Card>

                <Card title={`Failed requests (${failedRequests.length})`}>
                  {failedRequests.length === 0 ? (
                    <p className="text-sm text-base-content/60">No request failed before this ticket was sent.</p>
                  ) : (
                    <ul className="divide-y divide-base-300">
                      {failedRequests.map((req, i) => (
                        <li key={req.id || i} className="py-3 text-sm first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                            <p className="min-w-0 break-all font-mono">
                              <span className="font-semibold">{req.method}</span> {req.url}
                            </p>
                            <span className="text-base-content/60">{new Date(req.timestamp).toLocaleTimeString()}</span>
                          </div>
                          <p className="text-error">
                            {req.status} {req.statusText}
                          </p>
                          {req.responseData && (
                            <CodeBlock>
                              {typeof req.responseData === 'object'
                                ? JSON.stringify(req.responseData, null, 2)
                                : String(req.responseData)}
                            </CodeBlock>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card title={`Page errors (${consoleErrors.length})`}>
                  {consoleErrors.length === 0 ? (
                    <p className="text-sm text-base-content/60">No page errors before this ticket was sent.</p>
                  ) : (
                    <ul className="divide-y divide-base-300">
                      {consoleErrors.map((err, i) => (
                        <li key={err.id || i} className="py-3 text-sm first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                            <p className="min-w-0 break-words text-error">{err.message}</p>
                            <span className="text-base-content/60">{new Date(err.timestamp).toLocaleTimeString()}</span>
                          </div>
                          {err.stack && <CodeBlock>{err.stack}</CodeBlock>}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card
                  title="Server logs"
                  action={
                    <button
                      type="button"
                      onClick={handleFetchServerLogs}
                      disabled={isLoadingLogs}
                      className="btn btn-outline btn-sm"
                    >
                      {isLoadingLogs ? 'Loading...' : hasFetchedLogs ? 'Refresh' : 'Load logs'}
                    </button>
                  }
                >
                  {!hasFetchedLogs ? (
                    <p className="text-sm text-base-content/60">
                      Shows what the server recorded five minutes before and after this ticket.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Log level"
                          value={logLevelFilter}
                          onChange={(e) => setLogLevelFilter(e.target.value)}
                          className="select select-sm w-36"
                        >
                          <option value="ALL">All levels</option>
                          <option value="ERROR">Errors</option>
                          <option value="WARN">Warnings</option>
                          <option value="INFO">Info</option>
                        </select>
                        <input
                          type="search"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder="Search logs"
                          aria-label="Search logs"
                          className="input input-sm min-w-0 flex-1"
                        />
                        <button type="button" onClick={handleCopyLogs} className="btn btn-ghost btn-sm">
                          {isCopiedLogs ? <FaCheck className="text-success" /> : <FaCopy />} Copy all
                        </button>
                      </div>
                      <div className="max-h-[500px] space-y-1 overflow-y-auto rounded-xl bg-neutral p-3 font-mono text-xs text-neutral-content">
                        {filteredServerLogs.length === 0 ? (
                          <p className="py-8 text-center opacity-70">No log lines match.</p>
                        ) : (
                          filteredServerLogs.map((log) => (
                            <p
                              key={log.id}
                              className={`whitespace-pre-wrap break-all border-l-2 px-2 py-1 leading-relaxed ${
                                log.level === 'ERROR'
                                  ? 'border-error bg-error/20'
                                  : log.level === 'WARN'
                                    ? 'border-warning bg-warning/20'
                                    : 'border-transparent'
                              }`}
                            >
                              <span className="opacity-70">{log.timestamp}</span>{' '}
                              <span className="font-semibold">{log.level}</span> {log.message}
                            </p>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              </>
            )}
          </div>

          <Card title="Details">
            <dl className="divide-y divide-base-200 text-sm">
              <Detail label="Category">{getCategory(ticket.category).label}</Detail>
              <Detail label="Reported by">
                <Person person={ticket.reportedByUser} />
              </Detail>
              <Detail label="Assigned to">
                {ticket.assignedToUser ? (
                  <Person person={ticket.assignedToUser} />
                ) : (
                  <span className="text-base-content/60">Nobody yet</span>
                )}
                {isAdmin && !ticket.assignedToUser && (
                  <button
                    type="button"
                    onClick={handleAssignToMe}
                    disabled={isUpdatingStatus}
                    className="btn btn-outline btn-sm mt-2 block"
                  >
                    Assign to me
                  </button>
                )}
              </Detail>
              <Detail label="Sent">{formatDateTime(ticket.createdAt)}</Detail>
              <Detail label="Last change">{formatDateTime(ticket.updatedAt)}</Detail>
              {ticket.currentRoute && (
                <Detail label="Page">
                  <button
                    type="button"
                    onClick={handleCopyRoute}
                    title="Copy page address"
                    className="inline-flex items-center gap-1.5 text-right hover:underline"
                  >
                    <span className="break-all">{ticket.currentRoute}</span>
                    {copiedRoute ? (
                      <FaCheck className="shrink-0 text-xs text-success" />
                    ) : (
                      <FaCopy className="shrink-0 text-xs text-base-content/60" />
                    )}
                  </button>
                </Detail>
              )}
            </dl>
          </Card>
        </div>
      </div>

      {isResolveModalOpen && (
        <Dialog
          title="Mark as resolved"
          subtitle="The person who reported it will see this."
          onClose={() => setIsResolveModalOpen(false)}
          footer={
            <>
              <button type="button" onClick={() => setIsResolveModalOpen(false)} className="btn btn-ghost btn-sm">
                Cancel
              </button>
              <button
                type="submit"
                form="resolve-form"
                disabled={isUpdatingStatus || !resolutionNotes.trim()}
                className="btn btn-primary btn-sm"
              >
                {isUpdatingStatus ? 'Saving...' : 'Mark as resolved'}
              </button>
            </>
          }
        >
          <form id="resolve-form" onSubmit={handleResolveSubmit}>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">How was it fixed?</span>
              <textarea
                required
                rows={5}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                className="textarea w-full"
                autoFocus
              />
            </label>
          </form>
        </Dialog>
      )}
    </RoleBasedLayout>
  );
};

export default TicketDetailPage;

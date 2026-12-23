import React, { useState, useEffect } from "react";
import chatAPI from "@/services/api/chatAPI";
import Dialog from "@/components/common/Dialog";
import { readableRole } from "@/utils/chatView";

const formatExactTime = (dateString) => {
  if (!dateString) return "—";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return "—";

  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  const timeStr = d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  if (isToday) {
    return `today at ${timeStr}`;
  }

  const dateStr = d.toLocaleDateString([], {
    day: "numeric",
    month: "short",
  });
  return `${dateStr} at ${timeStr}`;
};

const PeopleList = ({ title, people, empty, showTime }) => (
  <section>
    <h3 className="text-sm font-semibold">
      {title}
      {people.length > 0 ? ` (${people.length})` : ""}
    </h3>
    {people.length === 0 ? (
      <p className="mt-1 text-sm text-base-content/60">{empty}</p>
    ) : (
      <ul className="mt-1 divide-y divide-base-200">
        {people.map((person, index) => (
          <li key={`${person.userId}-${index}`} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium capitalize">{person.userName}</span>
              <span className="block text-base-content/60">{readableRole(person.userRole)}</span>
            </span>
            {showTime && <span className="shrink-0 text-base-content/60">{formatExactTime(person.readAt)}</span>}
          </li>
        ))}
      </ul>
    )}
  </section>
);

export const MessageInfoModal = ({ isOpen, onClose, message }) => {
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (!isOpen || !message?.id) {
      setInfo(null);
      return;
    }

    let isMounted = true;
    setLoading(true);

    chatAPI
      .getMessageInfo(message.id)
      .then((res) => {
        if (isMounted) {
          setInfo(res?.data || null);
        }
      })
      .catch((err) => {
        console.error("Failed to load message info:", err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, message?.id]);

  if (!isOpen) return null;

  const readByList = info?.readBy || [];
  const unreadByList = info?.unreadBy || [];

  return (
    <Dialog title="Seen by" onClose={onClose} dismissible>
      <div className="rounded-xl bg-base-200 px-3.5 py-2.5 text-sm">
        {message?.patientRefId && <p className="mb-1 font-medium text-primary">{message.patientRefId}</p>}
        <p className="line-clamp-4 whitespace-pre-wrap [overflow-wrap:anywhere]">{message?.content}</p>
        <p className="mt-1 text-xs text-base-content/60">Sent {formatExactTime(message?.createdAt)}</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <span className="loading loading-spinner text-primary" />
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          <PeopleList title="Read" people={readByList} empty="Nobody has read this yet." showTime />
          {unreadByList.length > 0 && <PeopleList title="Not read yet" people={unreadByList} />}
        </div>
      )}
    </Dialog>
  );
};

export default MessageInfoModal;

import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaRegComment } from "react-icons/fa";
import { formatDate, getCategory, personName } from "./ticketMeta";
import { TicketPriority, TicketStatus } from "./TicketLabels";

const TicketMeta = ({ ticket }) => (
  <span className="flex flex-wrap items-center gap-x-3 text-sm text-base-content/60">
    <span>{ticket.ticketNumber}</span>
    <span>{getCategory(ticket.category).label}</span>
    {ticket.comments?.length > 0 && (
      <span className="relative inline-flex items-center gap-1">
        <FaRegComment className="text-xs" /> {ticket.comments.length}
        <span className="sr-only">replies</span>
      </span>
    )}
  </span>
);

/** A table on wide screens and a plain list on phones. */
const TicketTable = ({ tickets, showReporter = true }) => {
  const navigate = useNavigate();
  return (
    <>
      <ul className="divide-y divide-base-300 md:hidden">
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link to={`/tickets/${ticket.id}`} className="block space-y-1.5 px-4 py-3.5 active:bg-base-200">
              <span className="block font-medium">{ticket.title}</span>
              <TicketMeta ticket={ticket} />
              <span className="flex flex-wrap items-center gap-3 pt-0.5">
                <TicketStatus status={ticket.status} />
                <TicketPriority priority={ticket.priority} />
              </span>
              <span className="block text-sm text-base-content/60">
                {showReporter && <span className="capitalize">{personName(ticket.reportedByUser)}, </span>}
                {formatDate(ticket.createdAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="table w-full">
          <thead>
            <tr className="border-b border-base-300 text-sm font-medium text-base-content/60">
              <th>Issue</th>
              {showReporter && <th>Reported by</th>}
              <th>Priority</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((ticket) => (
              <tr
                key={ticket.id}
                onClick={() => navigate(`/tickets/${ticket.id}`)}
                className="cursor-pointer border-b border-base-300 transition-colors last:border-0 hover:bg-base-200"
              >
                <td className="w-full max-w-0 py-3">
                  <Link
                    to={`/tickets/${ticket.id}`}
                    onClick={(event) => event.stopPropagation()}
                    className="block truncate font-medium hover:underline"
                  >
                    {ticket.title}
                  </Link>
                  <TicketMeta ticket={ticket} />
                </td>
                {showReporter && (
                  <td className="whitespace-nowrap capitalize">{personName(ticket.reportedByUser)}</td>
                )}
                <td>
                  <TicketPriority priority={ticket.priority} />
                </td>
                <td>
                  <TicketStatus status={ticket.status} />
                </td>
                <td className="whitespace-nowrap text-base-content/60">{formatDate(ticket.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default TicketTable;

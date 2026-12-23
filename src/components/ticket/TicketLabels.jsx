import React from "react";
import { FaExclamationTriangle } from "react-icons/fa";
import { getPriority, getStatus } from "./ticketMeta";

export const TicketStatus = ({ status }) => {
  const { label, dot } = getStatus(status);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-base-300 px-2.5 py-0.5 text-sm">
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
      {label}
    </span>
  );
};

export const TicketPriority = ({ priority }) => {
  const { label } = getPriority(priority);
  const look = priority === "critical" ? "font-semibold text-error" : priority === "high" ? "font-semibold" : "";
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm ${look}`}>
      {(priority === "critical" || priority === "high") && (
        <FaExclamationTriangle className={`text-xs ${priority === "high" ? "text-warning" : ""}`} />
      )}
      {label}
    </span>
  );
};

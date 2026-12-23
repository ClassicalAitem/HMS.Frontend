import { FaBug, FaFileInvoiceDollar, FaPrint, FaQuestionCircle, FaStethoscope, FaTools } from "react-icons/fa";

export const TICKET_STATUSES = [
  { id: "open", label: "Open", dot: "bg-warning" },
  { id: "in_progress", label: "In progress", dot: "bg-info" },
  { id: "awaiting_feedback", label: "Waiting for reply", dot: "bg-secondary" },
  { id: "resolved", label: "Resolved", dot: "bg-success" },
  { id: "closed", label: "Closed", dot: "bg-base-content/40" },
];

export const TICKET_PRIORITIES = [
  { id: "low", label: "Low", hint: "A small issue or a question." },
  { id: "medium", label: "Medium", hint: "It slows the work down." },
  { id: "high", label: "High", hint: "It affects patient care or payments." },
  { id: "critical", label: "Critical", hint: "Work has stopped or a patient is at risk." },
];

export const TICKET_CATEGORIES = [
  { id: "software_bug", label: "Software", icon: FaBug, hint: "Error messages, buttons that do not work, slow pages." },
  { id: "hardware", label: "Computer or printer", icon: FaPrint, hint: "Printers, network and computer problems." },
  { id: "medical_equipment", label: "Medical equipment", icon: FaStethoscope, hint: "Monitors, lab machines and probes." },
  { id: "billing_hmo", label: "Billing and HMO", icon: FaFileInvoiceDollar, hint: "Prices, claims and receipts." },
  { id: "facility", label: "Building or ward", icon: FaTools, hint: "AC, power, plumbing and repairs." },
  { id: "other", label: "Something else", icon: FaQuestionCircle, hint: "Any other question." },
];

const find = (list, id) => list.find((item) => item.id === id);

export const getStatus = (id) => find(TICKET_STATUSES, id) || { id, label: id || "Unknown", dot: "bg-base-content/40" };
export const getPriority = (id) => find(TICKET_PRIORITIES, id) || { id, label: id || "Unknown" };
export const getCategory = (id) =>
  find(TICKET_CATEGORIES, id) || { id, label: id || "Something else", icon: FaQuestionCircle };

export const personName = (person) =>
  `${person?.firstName || ""} ${person?.lastName || ""}`.trim() || "Unknown staff";

export const formatDate = (value) =>
  new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export const formatDateTime = (value) =>
  new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

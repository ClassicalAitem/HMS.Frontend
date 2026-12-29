import { itemStamp } from "./antenatalItems.js";

export const createAntenatalComplaint = () => {
  const today = new Date();
  const date = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  return { date, complaint: "", complaintHistory: "", diagnosis: "" };
};

export const normalizeAntenatalComplaints = (record = {}) => {
  const entries = Array.isArray(record.complaints) && record.complaints.length
    ? record.complaints
    : (record.complaint || record.complaintHistory || record.diagnosis ? [{
        ...record,
        date: record.createdAt || record.updatedAt,
      }] : []);

  return entries.map((item) => ({
    ...itemStamp(item),
    date: item.date ? String(item.date).slice(0, 10) : "",
    complaint: item.complaint || "",
    complaintHistory: item.complaintHistory || "",
    diagnosis: item.diagnosis || "",
  }));
};

export const serializeAntenatalComplaints = (entries = []) =>
  entries
    .filter((item) => item.itemId || item.complaint?.trim() || item.complaintHistory?.trim() || item.diagnosis?.trim())
    .map((item) => ({
      ...(item.itemId && { itemId: item.itemId }),
      ...(item.date && !Number.isNaN(new Date(item.date).getTime()) && {
        date: new Date(item.date),
      }),
      complaint: item.complaint?.trim() || "",
      complaintHistory: item.complaintHistory?.trim() || "",
      diagnosis: item.diagnosis?.trim() || "",
    }));

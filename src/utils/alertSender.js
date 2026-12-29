import { readableRole } from './chatView.js';

/** Who sent an alert. The server usually puts the role in the name already, so it is only added when missing. */
export const getAlertSender = (alert) => {
  const { senderName, fromRole } = alert || {};
  const name = String(senderName || '').trim();
  if (!name && !fromRole) return '';
  if (!fromRole || /\([^)]+\)$/.test(name)) return name;
  return `${name || 'From: Staff'} (${readableRole(fromRole)})`;
};

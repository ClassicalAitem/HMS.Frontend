import React from 'react';
import { FaLock } from 'react-icons/fa';

/** Takes the place of the Remove button on an entry that can no longer be changed. */
const LockedNote = ({ addedByName }) => (
  <span
    className="inline-flex items-center gap-1.5 text-xs text-base-content/70"
    title="An entry can only be changed or removed within 24 hours of adding it"
  >
    <FaLock className="h-3 w-3" />
    Locked after 24 hours{addedByName ? ` • added by ${addedByName}` : ''}
  </span>
);

export default LockedNote;

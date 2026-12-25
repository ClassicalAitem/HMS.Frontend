import React from 'react';
import { formatNigeriaTime } from '@/utils/openedPatient';

/** Small note on a waiting list: another department has this patient open. Information only. */
const OpenedElsewhereNote = ({ opened }) => {
  if (!opened?.department) return null;
  return (
    <span className="text-[11px] font-medium text-info whitespace-nowrap">
      Opened by {opened.department}, {formatNigeriaTime(opened.at)}
    </span>
  );
};

export default OpenedElsewhereNote;

import React from 'react';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { readAttendance } from '@/utils/attendanceRow';

const HEADINGS = ['Shift', 'Staff Name', 'Role', 'First Login', 'Last Login', 'Hours', 'Last Activity'];

export const AttendanceHead = () => (
  <thead className="bg-base-200/50 text-xs font-semibold uppercase tracking-wider text-base-content/70">
    <tr>
      {HEADINGS.map((heading) => (
        <th key={heading} className="py-3 px-3">{heading}</th>
      ))}
    </tr>
  </thead>
);

/** One shift of one person, the same on the HR and super admin pages. */
export const AttendanceRow = ({ log, roleStyle }) => {
  const row = readAttendance(log);
  return (
    <tr className="hover:bg-base-200/40 transition-colors text-xs [&>td]:whitespace-nowrap [&>td]:px-3 [&>td]:py-3.5">
      <td>
        <p className="font-semibold text-base-content/80">{formatNigeriaDate(log.date)}</p>
        <p className="mt-0.5 text-base-content/60">{row.shift || (row.isOld ? 'Old counting' : 'No shift set')}</p>
      </td>
      <td className="font-bold text-base-content">{log.userName}</td>
      <td>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${roleStyle}`}>
          {String(log.userRole || 'staff').replace(/-/g, ' ')}
        </span>
      </td>
      <td>
        <p className="font-semibold text-base-content">{row.firstLogin}</p>
        {row.late && <p className="mt-0.5 font-semibold text-error">{row.late}</p>}
      </td>
      <td className="text-base-content/80">{row.isOld ? '—' : row.lastLogin}</td>
      <td>
        <p className="font-bold text-base-content">{row.hours}</p>
        {/* A night shift takes two lines, one for each day */}
        {row.range.split(/(?= to \d+ [A-Z])/).map((part) => (
          <p key={part} className="mt-0.5 text-base-content/70">{part.trim()}</p>
        ))}
        {row.leftEarly && <p className="mt-0.5 font-semibold text-error">{row.leftEarly}</p>}
      </td>
      <td>
        {row.lastActivity ? (
          <>
            <p className="font-semibold text-base-content">{row.lastActivity}</p>
            <p className="mt-0.5 text-base-content/70">{row.lastActivityTime}</p>
            <p className="mt-0.5 max-w-52 whitespace-normal break-words font-mono text-[11px] text-base-content/60">{row.endpoint}</p>
          </>
        ) : (
          <span className="text-base-content/60">Nothing saved</span>
        )}
      </td>
    </tr>
  );
};

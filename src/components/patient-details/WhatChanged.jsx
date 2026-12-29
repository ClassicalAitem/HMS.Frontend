import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FaChevronDown, FaHistory } from 'react-icons/fa';
import { SAVED_EVENT, getPatientActivity } from '@/services/api/patientActivityAPI';
import { staffName } from '@/utils/antenatalRecord';
import { getErrorMessage } from '@/utils/errorHandler';
import { formatNigeriaDate, formatNigeriaTime } from '@/utils/formatDateTimeUtils';
import { EmptyLine } from './Section';

const ROLE_NAMES = { hmo: 'HMO', 'human-resource': 'HR' };
// staffName already says these: "Dr. Ada", "Nurse Bola"
const IN_THE_NAME = ['doctor', 'medical-director', 'nurse'];
const roleName = (role) => ROLE_NAMES[role] || String(role || '').replace(/-/g, ' ');

const RoleAfterName = ({ role }) =>
  role && !IN_THE_NAME.includes(role) ? <span className="capitalize"> ({roleName(role)})</span> : null;

const byDay = (items) =>
  items.reduce((days, item) => {
    const day = formatNigeriaDate(item.at);
    const last = days[days.length - 1];
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
    return days;
  }, []);

/**
 * Who did what, at the bottom of a page. Pass only the ids of what the page shows: a consultation,
 * an antenatal record, a dependant or a patient. The server sends only what the reader's own role
 * did, or everyone's to a super admin. It starts closed and loads when opened.
 */
const WhatChanged = ({ patientId, dependantId, opdPatientId, consultationId, antenatalId, id = 'what-changed' }) => {
  const asked = useRef(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [registered, setRegistered] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (before, quiet = false) => {
    if (!(patientId || dependantId || opdPatientId || consultationId || antenatalId)) return;
    // A slow answer for the last patient must not land on this one
    const turn = ++asked.current;
    setLoading(!quiet);
    setError('');
    if (!before && !quiet) {
      setItems([]);
      setRegistered(null);
    }
    try {
      const page = await getPatientActivity({
        patientId: patientId || undefined,
        dependantId: dependantId || undefined,
        opdPatientId: opdPatientId || undefined,
        consultationId: consultationId || undefined,
        antenatalId: antenatalId || undefined,
        before,
      });
      if (turn !== asked.current) return;
      setItems((shown) => {
        if (!before) return page.items;
        const known = new Set(shown.map((item) => item.id));
        return [...shown, ...page.items.filter((item) => !known.has(item.id))];
      });
      if (!before) setRegistered(page.registered || null);
      setHasMore(page.hasMore);
    } catch (err) {
      if (turn === asked.current && !quiet) setError(getErrorMessage(err, 'Could not load what changed'));
    } finally {
      if (turn === asked.current) setLoading(false);
    }
  }, [patientId, dependantId, opdPatientId, consultationId, antenatalId]);

  useEffect(() => {
    if (!open) return undefined;
    load();
    // Something was just saved on this page. Several saves in a row reload the list once.
    let timer;
    const reload = () => {
      clearTimeout(timer);
      timer = setTimeout(() => load(undefined, true), 1500);
    };
    window.addEventListener(SAVED_EVENT, reload);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(SAVED_EVENT, reload);
    };
  }, [open, load]);

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="my-6 scroll-mt-16 rounded-2xl border border-base-300 bg-base-100">
      <div className="flex items-center gap-2 pr-4 sm:pr-5">
        <h2 id={`${id}-title`} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            onClick={() => setOpen((was) => !was)}
            className="flex w-full items-center gap-2.5 rounded-2xl px-4 py-3 text-left text-base font-semibold text-base-content sm:px-5"
          >
            <FaHistory className="h-4 w-4 shrink-0 text-primary" />
            What Changed
            <FaChevronDown className={`ml-auto h-3.5 w-3.5 shrink-0 text-base-content/60 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </h2>
        {open && !loading && (
          <button type="button" className="btn btn-ghost btn-sm text-primary" onClick={() => load()}>Refresh</button>
        )}
      </div>
      {open && <div id={`${id}-list`} className="border-t border-base-300 p-4 sm:p-5">
        {registered && (
          <p className="mb-4 rounded-xl bg-base-200 px-3 py-2 text-sm text-base-content/80">
            {'Registered on '}{formatNigeriaDate(registered.at)}{', '}{formatNigeriaTime(registered.at)}
            {registered.byName ? (
              <>
                {' by '}<span className="font-medium text-base-content">{staffName(registered.byName, registered.byRole)}</span>
                <RoleAfterName role={registered.byRole} />
              </>
            ) : '. The staff name was not saved.'}
          </p>
        )}
        {error && (
          <p role="alert" className="py-4 text-center text-sm text-error">
            {error}
            <button type="button" className="btn btn-ghost btn-sm ml-2" onClick={() => load()}>Try again</button>
          </p>
        )}
        {!error && !loading && !items.length && <EmptyLine>Nothing has been recorded yet</EmptyLine>}

        {items.length > 0 && (
          <div className="max-h-[32rem] space-y-4 overflow-y-auto pr-1">
            {byDay(items).map(({ day, items: ofDay }) => (
              <div key={day}>
                <h3 className="sticky top-0 bg-base-100 py-1 text-sm font-semibold text-base-content/70">{day}</h3>
                <ul className="divide-y divide-base-200">
                  {ofDay.map((item) => (
                    <li key={item.id} className="py-2.5 text-sm">
                      <p className="font-medium text-base-content">{item.text}</p>
                      <p className="text-base-content/70">
                        <span className="font-medium">{staffName(item.byName, item.byRole)}</span>
                        <RoleAfterName role={item.byRole} />
                        {' • '}{formatNigeriaTime(item.at)}
                      </p>
                      {item.details?.length > 0 && (
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-base-content/80">
                          {item.details.map((line, index) => <li key={index} className="break-words">{line}</li>)}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {loading && (
          <div className="space-y-3 pt-2" aria-label="Loading">
            <div className="skeleton h-10 w-full" />
            <div className="skeleton h-10 w-full" />
          </div>
        )}
        {hasMore && !loading && !error && (
          <button
            type="button"
            className="btn btn-ghost btn-sm mt-3 text-primary"
            onClick={() => load(items[items.length - 1].at)}
          >
            Show older
          </button>
        )}
      </div>}
    </section>
  );
};

export default WhatChanged;

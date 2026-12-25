import React, { useEffect, useState } from 'react';
import { FaTimes } from 'react-icons/fa';
import { getOwedCredits } from '@/services/api/patientCreditAPI';
import OwedList from './OwedList';

/** The cashier's view of the money owed to patients. The accountant is the one who gives it back. */
const OwedCredits = () => {
  const [credits, setCredits] = useState([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    getOwedCredits()
      .then(({ owed }) => setCredits(owed))
      .catch((error) => console.warn('Could not load the money owed to patients', error));
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event) => event.key === 'Escape' && setIsOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  if (!credits.length) return null;

  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setIsOpen(true)}>
        Owed to patients ({credits.length})
      </button>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => event.target === event.currentTarget && setIsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="owed-title"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-base-100 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-base-300 p-5">
              <div>
                <h2 id="owed-title" className="text-lg font-semibold text-base-content">
                  Money we owe patients
                </h2>
                <p className="text-sm text-base-content/70">
                  Use it on their next bill, or send them to the accountant for the cash.
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-circle btn-sm" onClick={() => setIsOpen(false)} aria-label="Close">
                <FaTimes />
              </button>
            </div>
            <div className="overflow-y-auto px-5">
              <OwedList credits={credits} patientPath="/cashier/patient-details" />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OwedCredits;

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaExclamationTriangle } from 'react-icons/fa';
import { registerDrugWarningDialog } from '@/utils/drugWarnings';

const heading = (warning) => {
  if (warning.type === 'allergy') return `${warning.drug}: allergy to ${warning.against}`;
  if (warning.type === 'clash') return `${warning.drug} with ${warning.against}`;
  return warning.drug;
};

/** Stops a prescription that clashes with an allergy or another medicine until the prescriber decides. */
const DrugWarningDialog = () => {
  const [request, setRequest] = useState(null);
  const [reason, setReason] = useState('');

  useEffect(
    () =>
      registerDrugWarningDialog((next) => {
        setReason('');
        setRequest((previous) => {
          previous?.resolve(null);
          return next;
        });
      }),
    []
  );

  if (!request) return null;

  const answer = (value) => {
    request.resolve(value);
    setRequest(null);
  };

  return createPortal(
    <div className="modal modal-open z-[1100]" role="alertdialog" aria-modal="true" aria-labelledby="drug-warning-title">
      <form
        className="modal-box max-w-lg space-y-4 border-t-8 border-warning"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          answer(reason.trim());
        }}
      >
        <div className="flex items-start gap-3">
          <FaExclamationTriangle className="mt-1 shrink-0 text-xl text-warning" />
          <div>
            <h2 id="drug-warning-title" className="text-lg font-semibold text-base-content">Check this prescription</h2>
            <p className="text-sm text-base-content/70">Nothing has been saved yet.</p>
          </div>
        </div>

        <ul className="space-y-2">
          {request.warnings.map((warning) => (
            <li key={warning.key} className="rounded-xl border border-base-300 px-4 py-3">
              <p className="font-medium text-base-content">{heading(warning)}</p>
              <p className="text-sm text-base-content/75">
                {warning.reason}{warning.current ? ' The patient is already taking this.' : ''}
              </p>
            </li>
          ))}
        </ul>

        <button type="button" autoFocus className="btn btn-primary w-full" onClick={() => answer(null)}>
          Go back and change it
        </button>

        <div className="space-y-2 border-t border-base-300 pt-4">
          <label className="block space-y-2 text-sm">
            <span>To give it anyway, write why. The pharmacist will see this.</span>
            <input
              type="text"
              className="input input-bordered w-full"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-outline btn-error w-full" disabled={reason.trim().length < 3}>
            Prescribe anyway
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};

export default DrugWarningDialog;

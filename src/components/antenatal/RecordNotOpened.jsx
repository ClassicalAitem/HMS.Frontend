import React from 'react';
import { WRONG_RECORD } from '@/utils/antenatalOwner';

/** Takes the place of the edit form when the right record could not be opened, so nothing can be saved. */
const RecordNotOpened = ({ onBack }) => (
  <div className="card mx-auto max-w-md border border-base-200 bg-base-100 p-6 text-center">
    <h1 className="text-lg font-bold">Record not opened</h1>
    <p className="mt-2 text-sm">{WRONG_RECORD}</p>
    <button type="button" className="btn btn-primary btn-sm mx-auto mt-4" onClick={onBack}>Go back</button>
  </div>
);

export default RecordNotOpened;

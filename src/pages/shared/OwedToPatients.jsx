import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import KolakLoader from '@/components/common/KolakLoader';
import OwedList from '@/components/cashier/OwedList';
import { getOwedCredits } from '@/services/api/patientCreditAPI';

/** Money owed to patients. The accountant gives it back; others can only look. */
const OwedToPatients = ({ Layout, patientPath, canGiveBack = false }) => {
  const [data, setData] = useState({ owed: [], givenBack: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('owed');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await getOwedCredits());
    } catch (error) {
      console.error(error);
      toast.error('Could not load the money owed to patients');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const search = query.trim().toLowerCase();
  const visible = data[tab].filter((credit) =>
    `${credit.patientName} ${credit.hospitalId || ''}`.toLowerCase().includes(search)
  );
  const emptyText = search
    ? 'No patients matched your search.'
    : tab === 'owed'
      ? 'We do not owe any patient.'
      : 'Nothing has been given back yet.';

  return (
    <Layout>
      {loading && <KolakLoader fullscreen text="Loading money owed to patients..." />}
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-base-200 bg-base-100 p-6 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-base-content sm:text-3xl">Owed to Patients</h1>
            <p className="mt-1 text-sm text-base-content/70">
              They paid too much, or paid for a service they did not get.
            </p>
          </div>
          <div className="md:text-right">
            <p className="text-sm text-base-content/70">Total owed</p>
            <p className="text-2xl font-bold text-base-content">₦{data.total.toLocaleString()}</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Money owed">
            {[
              { id: 'owed', label: `Still owed (${data.owed.length})` },
              { id: 'givenBack', label: 'Given back' },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-ghost border border-base-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or hospital ID"
            aria-label="Search patients"
            className="input input-bordered input-sm w-full sm:w-72"
          />
        </div>

        <div className="rounded-2xl border border-base-200 bg-base-100 px-5 py-2 shadow-sm">
          <OwedList
            credits={visible}
            emptyText={emptyText}
            patientPath={patientPath}
            canGiveBack={canGiveBack && tab === 'owed'}
            onDone={load}
          />
        </div>
      </div>
    </Layout>
  );
};

export default OwedToPatients;

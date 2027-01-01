import { useCallback, useEffect, useState } from 'react';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import DataTable from '@/components/common/DataTable';
import { PageIntro } from '@/components/common/shell/PageParts';
import { useNotifications } from '@/contexts/NotificationContext';
import { getAdmittedNow } from '@/services/api/admissionApi';
import { lagosDayAndTime } from '@/utils/shiftTimes';

const columns = [
  {
    key: 'name',
    title: 'Patient',
    sortable: true,
    render: (name, row) => (
      <div>
        <p className="font-medium capitalize">{name}</p>
        {row.dependantOf && <p className="text-xs text-base-content/60">Dependant of {row.dependantOf}</p>}
      </div>
    ),
  },
  { key: 'hospitalId', title: 'Hospital ID', render: (value) => value || 'Not set' },
  { key: 'ward', title: 'Ward', sortable: true, render: (value) => value || 'Not set' },
  { key: 'bedNumber', title: 'Bed' },
  { key: 'admittedAt', title: 'Admitted', sortable: true, render: (value) => lagosDayAndTime(value) },
];

/** Who is on a ward and where, for roles that have no ward page of their own. Nothing clinical. */
const AdmittedPatients = () => {
  const { admittedUpdate } = useNotifications();
  const [patients, setPatients] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getAdmittedNow().then(setPatients).catch(() => setFailed(true));
  }, []);

  // Again whenever someone is admitted or discharged
  useEffect(load, [load, admittedUpdate]);

  return (
    <RoleBasedLayout>
      <div className="space-y-5">
        <PageIntro title="Admitted patients" subtitle="Who is on a ward now, and which bed they are in" />
        {patients ? (
          patients.length ? (
            <DataTable data={patients} columns={columns} initialEntriesPerPage={10} searchPlaceholder="Search by name, ward or hospital ID" />
          ) : (
            <p className="rounded-2xl border border-base-300 bg-base-100 p-8 text-center text-sm text-base-content/65">No patient is admitted right now.</p>
          )
        ) : failed ? (
          <div className="rounded-2xl border border-base-300 bg-base-100 p-8 text-center">
            <p className="font-medium">Admitted patients could not be loaded.</p>
            <button type="button" className="btn btn-primary btn-sm mt-3" onClick={load}>Try again</button>
          </div>
        ) : (
          <div className="skeleton h-72 w-full rounded-2xl" />
        )}
      </div>
    </RoleBasedLayout>
  );
};

export default AdmittedPatients;

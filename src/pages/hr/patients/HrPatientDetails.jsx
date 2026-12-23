import React from 'react';
import HrLayout from '@/layouts/hr/HrLayout';
import PatientProfilePage from '@/components/patient-details/PatientProfilePage';

const SEND_ROLES = ['nurse', 'doctor', 'medical-director', 'pharmacist', 'medical-laboratory', 'labtechnician', 'cashier', 'hmo'];

const HrPatientDetails = () => (
  <HrLayout>
    <PatientProfilePage
      basePath="/dashboard/hr/patients"
      listPath="/dashboard/hr/patients"
      sendRoles={SEND_ROLES}
    />
  </HrLayout>
);

export default HrPatientDetails;

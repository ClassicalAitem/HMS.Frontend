import React from 'react';
import SuperAdminLayout from '@/layouts/superadmin/SuperAdminLayout';
import PatientProfilePage from '@/components/patient-details/PatientProfilePage';

const SEND_ROLES = ['nurse', 'doctor', 'medical-director', 'pharmacist', 'medical-laboratory', 'labtechnician', 'cashier', 'hmo', 'sonographer'];

const PatientDetails = () => (
  <SuperAdminLayout>
    <PatientProfilePage
      basePath="/superadmin/patients/patientDetails"
      listPath="/superadmin/patients"
      sendRoles={SEND_ROLES}
      afterSend="/superadmin/patients"
      canManage
      canDelete
      canDiscount
      withAdmissions
    />
  </SuperAdminLayout>
);

export default PatientDetails;

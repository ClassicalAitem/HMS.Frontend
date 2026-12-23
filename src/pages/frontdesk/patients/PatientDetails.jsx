import React from 'react';
import { FrontdeskLayout } from '@/layouts/frontdesk';
import PatientProfilePage from '@/components/patient-details/PatientProfilePage';

const SEND_ROLES = ['nurse', 'doctor', 'medical-director', 'pharmacist', 'medical-laboratory', 'labtechnician', 'cashier', 'hmo'];

const PatientDetails = () => (
  <FrontdeskLayout>
    <PatientProfilePage
      basePath="/frontdesk/patients"
      listPath="/frontdesk/patients"
      sendRoles={SEND_ROLES}
      afterSend="/frontdesk/dashboard"
      canManage
      canTransfer
    />
  </FrontdeskLayout>
);

export default PatientDetails;

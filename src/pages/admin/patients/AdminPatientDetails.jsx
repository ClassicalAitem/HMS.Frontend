import React from 'react';
import AdminLayout from '@/layouts/admin/AdminLayout';
import PatientProfilePage from '@/components/patient-details/PatientProfilePage';

const AdminPatientDetails = () => (
  <AdminLayout>
    <PatientProfilePage basePath="/dashboard/admin/patients" listPath="/dashboard/admin/patients" withLabResults />
  </AdminLayout>
);

export default AdminPatientDetails;

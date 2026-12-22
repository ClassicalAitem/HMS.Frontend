import React, { useState, useEffect } from 'react';
import { SuperAdminLayout } from '@/layouts/superadmin';
import { Link } from 'react-router-dom';
import { PiUsersThreeDuotone } from 'react-icons/pi';
import { LuUserRoundCheck } from 'react-icons/lu';
import { MdOutlineStore } from 'react-icons/md';
import { FiFileText, FiSettings, FiUserPlus } from 'react-icons/fi';
import {
  FaCalendarAlt,
  FaHospital,
  FaClipboardCheck,
  FaUsersCog,
  FaBed,
} from 'react-icons/fa';
import { PageIntro, StatGrid } from '@/components/common/shell/PageParts';
import { getDisplayName } from '@/utils/rolePaths';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { fetchMetrics } from '../../../store/slices/metricsSlice';

const SuperAdminDashboard = () => {
  const dispatch = useAppDispatch();
  const { metrics, isLoading, error } = useAppSelector((state) => state.metrics);
  const { user } = useAppSelector((state) => state.auth);

  useEffect(() => {
    dispatch(fetchMetrics());
  }, [dispatch]);

  const getCurrentDate = () => {
    return formatNigeriaDate(new Date());
  };

  const operationalActions = [
    { label: 'Patient Directory', description: 'Review patients and dependants', path: '/superadmin/patients', icon: FaHospital },
    { label: 'Inpatient Admissions', description: 'Track ward admissions and patient care records', path: '/superadmin/admitted', icon: FaBed },
    { label: 'Manage Users', description: 'Control staff access and roles', path: '/superadmin/users', icon: FaUsersCog },
    { label: 'Appointments', description: 'Review the hospital schedule', path: '/superadmin/appointments', icon: FaCalendarAlt },
    { label: 'Registration', description: 'Register a new patient', path: '/superadmin/registration', icon: FiUserPlus },
    { label: 'Generate Reports', description: 'Export operational insights', path: '/superadmin/reports', icon: FaClipboardCheck },
    { label: 'Activity Log', description: 'See who changed what, and when', path: '/superadmin/settings/audit-logs', icon: FiFileText },
    { label: 'System Settings', description: 'Configure hospital operations', path: '/superadmin/settings', icon: FiSettings },
  ];

  return (
    <SuperAdminLayout>
      <div className="mb-5">
        <PageIntro
          title={`Welcome back, ${getDisplayName(user, "Super Admin")}`}
          subtitle={getCurrentDate()}
          actions={
            <>
              <Link to="/superadmin/reports" className="btn btn-outline btn-primary"><FaClipboardCheck /> Reports</Link>
              <Link to="/superadmin/registration" className="btn btn-primary"><FiUserPlus /> Register patient</Link>
            </>
          }
        />
      </div>

      {/* Error Display */}
      {error && (
        <div className="alert alert-error mb-4">
          <span>Error loading metrics: {error}</span>
        </div>
      )}

      <StatGrid
        loading={isLoading}
        stats={[
          { label: 'Patients', value: metrics?.totalPatients, hint: 'Registered in the system', icon: PiUsersThreeDuotone, to: '/superadmin/patients' },
          { label: 'Admitted now', value: metrics?.totalAdmittedPatients, hint: 'Currently on the ward', icon: FaBed, to: '/superadmin/admitted' },
          { label: 'Active staff', value: metrics?.totalActiveStaff, hint: 'Accounts in use', icon: LuUserRoundCheck, to: '/superadmin/users' },
          { label: 'Departments', value: metrics?.totalDepartments, hint: 'Set up in the hospital', icon: MdOutlineStore, to: '/superadmin/settings/hospital-setup' },
        ]}
      />

      <section className="mt-5 rounded-2xl border border-base-300 bg-base-100 p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold text-base-content">Manage the hospital</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {operationalActions.map(({ label, description, path, icon: Icon }) => (
            <Link key={path} to={path} className="group flex items-center gap-3 rounded-xl border border-base-300 p-4 transition-colors hover:border-primary/50 hover:bg-base-200">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-base-content">{label}</span>
                <span className="block text-xs text-base-content/65">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </SuperAdminLayout>
  );
};

export default SuperAdminDashboard;

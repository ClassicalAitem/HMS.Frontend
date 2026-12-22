import React from 'react';
import { MdOutlineDashboard, MdSupervisorAccount, MdSecurity, MdSettings, MdAnalytics, MdCalendarMonth, MdPregnantWoman, MdBiotech, MdEventNote, MdAccessTime, MdDirectionsWalk, MdInventory2 } from "react-icons/md";
import { FaBed, FaFileInvoiceDollar, FaClipboardCheck, FaProcedures, FaIdCard, FaExclamationTriangle } from "react-icons/fa";
import { useLocation } from 'react-router-dom';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();



  const menuItems = [
    {
      icon: MdOutlineDashboard,
      label: 'Dashboard',
      path: '/dashboard/superadmin',
      active: location.pathname === '/dashboard/superadmin'
    },
    {
      icon: MdAnalytics,
      label: 'Generate Reports',
      path: '/superadmin/reports',
      active: location.pathname === '/superadmin/reports'
    },
    {
      icon: MdSupervisorAccount,
      label: 'Manage Users',
      path: '/superadmin/users',
      active: location.pathname === '/superadmin/users'
    },
    {
      icon: MdEventNote,
      label: 'Rota & Leave',
      path: '/staff/rota',
      active: location.pathname.startsWith('/staff/rota'),
    },
    {
      icon: FaExclamationTriangle,
      label: 'Critical results',
      path: '/critical-results',
      active: location.pathname === '/critical-results',
    },
    {
      icon: MdAccessTime,
      label: 'Attendance',
      path: '/dashboard/hr/attendance',
      active: location.pathname.startsWith('/dashboard/hr/attendance'),
    },
    {
      icon: MdSupervisorAccount,
      label: 'Patients',
      path: '/superadmin/patients',
      active: location.pathname === '/superadmin/patients' || location.pathname.startsWith('/superadmin/patients/:patientId')
    },
    {
      icon: FaFileInvoiceDollar,
      label: 'Patient Billings',
      path: '/superadmin/billings',
      active: location.pathname.startsWith('/superadmin/billings')
    },
    {
      icon: FaBed,
      label: 'Admission',
      path: '/superadmin/admitted',
      active: location.pathname.startsWith('/superadmin/admitted')
    },
    {
      icon: FaProcedures,
      label: 'Surgeries',
      path: '/dashboard/admin/surgeries',
      active: location.pathname.startsWith('/dashboard/admin/surgeries'),
    },
    {
      icon: MdBiotech,
      label: 'Lab & Scans',
      path: '/dashboard/admin/diagnostics',
      active: location.pathname.startsWith('/dashboard/admin/diagnostics'),
    },
    {
      icon: MdPregnantWoman,
      label: 'Antenatal',
      path: '/dashboard/admin/antenatal',
      active: location.pathname.startsWith('/dashboard/admin/antenatal'),
    },
    {
      icon: MdDirectionsWalk,
      label: 'Walk-in Patients',
      path: '/dashboard/admin/opd',
      active: location.pathname.startsWith('/dashboard/admin/opd'),
    },
    {
      icon: FaIdCard,
      label: 'HMO Attendance',
      path: '/dashboard/admin/hmo-attendance',
      active: location.pathname.startsWith('/dashboard/admin/hmo-attendance'),
    },
    {
      icon: MdInventory2,
      label: 'Supplies',
      path: '/dashboard/admin/supplies',
      active: location.pathname.startsWith('/dashboard/admin/supplies'),
    },
    {
      icon: FaClipboardCheck,
      label: 'Approvals',
      path: '/superadmin/approvals',
      active: location.pathname.startsWith('/superadmin/approvals')
    },
    {
      icon: MdCalendarMonth,
      label: 'Appointments',
      path: '/superadmin/appointments',
      active: location.pathname.startsWith('/superadmin/appointments')
    },
    {
      icon: MdSecurity,
      label: 'Registration',
      path: '/superadmin/registration',
      active: location.pathname === '/superadmin/registration'
    },
    {
      icon: MdSettings,
      label: 'Settings',
      path: '/superadmin/settings',
      active: location.pathname.startsWith('/superadmin/settings')
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

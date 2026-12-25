import React from 'react';
import { useLocation } from 'react-router-dom';
import { FaTerminal, FaHeartbeat, FaHospital, FaShieldAlt, FaTicketAlt } from 'react-icons/fa';
import SidebarShell from '@/components/common/shell/SidebarShell';
import { getSuperAdminMenu } from '@/components/superadmin/dashboard/superAdminMenu';
import { useAppSelector } from '@/store/hooks';
import { normalizeRole } from '@/utils/rolePaths';

const HOSPITAL = { icon: FaHospital, label: 'Hospital' };

const DeveloperSidebar = ({ onCloseSidebar }) => {
  const { pathname } = useLocation();
  const user = useAppSelector((state) => state.auth.user);

  const technicalItems = [
    {
      icon: FaHeartbeat,
      label: 'Server status',
      path: '/developer/health',
      active: pathname === '/developer/health',
      section: 'Server',
    },
    {
      icon: FaTerminal,
      label: 'Server logs',
      path: '/developer/logs',
      active: pathname === '/developer/logs',
    },
    {
      icon: FaTicketAlt,
      label: 'Support tickets',
      path: '/tickets',
      active: pathname.startsWith('/tickets'),
    },
  ];

  // IT support looks after the server and tickets only.
  const isDeveloper = normalizeRole(user) === 'developer';
  if (isDeveloper) {
    technicalItems.push({
      icon: FaShieldAlt,
      label: 'Two-step sign-in',
      path: '/developer/two-factor',
      active: pathname === '/developer/two-factor',
    });
  }
  const hospitalItems = isDeveloper ? getSuperAdminMenu(pathname) : [];
  const items = [
    ...technicalItems,
    ...hospitalItems.map((item) => ({ ...item, fold: HOSPITAL })),
  ];

  return <SidebarShell items={items} onCloseSidebar={onCloseSidebar} />;
};

export default DeveloperSidebar;

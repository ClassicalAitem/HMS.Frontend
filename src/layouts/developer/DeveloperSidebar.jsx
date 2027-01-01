import React from 'react';
import { LuActivity, LuHospital, LuLifeBuoy, LuShieldCheck, LuSquareTerminal } from "react-icons/lu";
import { useLocation } from 'react-router-dom';
import SidebarShell from '@/components/common/shell/SidebarShell';
import { getSuperAdminMenu } from '@/components/superadmin/dashboard/superAdminMenu';
import { useAppSelector } from '@/store/hooks';
import { normalizeRole } from '@/utils/rolePaths';

const HOSPITAL = { icon: LuHospital, label: 'Hospital' };

const DeveloperSidebar = ({ onCloseSidebar }) => {
  const { pathname } = useLocation();
  const user = useAppSelector((state) => state.auth.user);

  const technicalItems = [
    {
      icon: LuActivity,
      label: 'Server status',
      path: '/developer/health',
      active: pathname === '/developer/health',
      section: 'Server',
    },
    {
      icon: LuSquareTerminal,
      label: 'Server logs',
      path: '/developer/logs',
      active: pathname === '/developer/logs',
    },
    {
      icon: LuLifeBuoy,
      label: 'Support tickets',
      path: '/tickets',
      active: pathname.startsWith('/tickets'),
    },
  ];

  // IT support looks after the server and tickets only.
  const isDeveloper = normalizeRole(user) === 'developer';
  if (isDeveloper) {
    technicalItems.push({
      icon: LuShieldCheck,
      label: 'Two-step sign-in',
      path: '/developer/two-factor',
      active: pathname === '/developer/two-factor',
    });
  }
  const hospitalItems = isDeveloper ? getSuperAdminMenu(pathname) : [];
  const items = [
    ...technicalItems,
    // Kept outside the fold so its number is always on screen
    ...hospitalItems.filter((item) => item.count),
    ...hospitalItems.filter((item) => !item.count).map((item) => ({ ...item, fold: HOSPITAL })),
  ];

  return <SidebarShell items={items} onCloseSidebar={onCloseSidebar} />;
};

export default DeveloperSidebar;

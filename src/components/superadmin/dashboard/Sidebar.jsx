import React from 'react';
import { useLocation } from 'react-router-dom';
import SidebarShell from "@/components/common/shell/SidebarShell";
import DeveloperSidebar from '@/layouts/developer/DeveloperSidebar';
import { useAppSelector } from '@/store/hooks';
import { normalizeRole } from '@/utils/rolePaths';
import { getSuperAdminMenu } from './superAdminMenu';

const Sidebar = ({ onCloseSidebar }) => {
  const { pathname } = useLocation();
  const user = useAppSelector((state) => state.auth.user);

  // Developers open the same pages, with their server tools in the menu as well.
  if (normalizeRole(user) === 'developer') return <DeveloperSidebar onCloseSidebar={onCloseSidebar} />;
  return <SidebarShell items={getSuperAdminMenu(pathname)} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

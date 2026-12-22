import React from 'react';
import { useLocation } from 'react-router-dom';
import { FaTerminal, FaHeartbeat, FaTicketAlt } from 'react-icons/fa';
import SidebarShell from '@/components/common/shell/SidebarShell';

const DeveloperSidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: FaTerminal,
      label: 'Live Server Logs',
      path: '/developer/logs',
      active: location.pathname === '/developer/logs',
      badge: 'Live',
    },
    {
      icon: FaHeartbeat,
      label: 'System & API Health',
      path: '/developer/health',
      active: location.pathname === '/developer/health',
    },
    {
      icon: FaTicketAlt,
      label: 'Support Tickets',
      path: '/tickets',
      active: location.pathname.startsWith('/tickets'),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default DeveloperSidebar;

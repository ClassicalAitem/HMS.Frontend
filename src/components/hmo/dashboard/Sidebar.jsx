import React from 'react';
import { LuBedDouble, LuFlaskConical, LuInbox, LuLayoutDashboard, LuUsers } from "react-icons/lu";
import { useLocation } from 'react-router-dom';
import { useNotifications } from '@/contexts/NotificationContext';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount, labReadyCount } = useNotifications();



  const isOnIncoming = location.pathname.startsWith('/dashboard/hmo/incoming');

  const menuItems = [
    { icon: LuLayoutDashboard, label: "Dashboard", path: "/dashboard/hmo",  active: location.pathname === '/dashboard/hmo' },
    { icon: LuInbox, label: "Incoming", path: "/dashboard/hmo/incoming", active: isOnIncoming, badge: incomingCount },
    { icon: LuBedDouble, label: "Admissions", path: '/dashboard/hmo/admissions', count: 'admitted', active: location.pathname.startsWith('/dashboard/hmo/admissions') },
    { icon: LuUsers, label: "Hmo Patients", path: '/dashboard/hmo/patients', active: location.pathname === '/dashboard/hmo/patients' },
    { icon: LuFlaskConical, label: "Lab Results", path: '/dashboard/hmo/lab-results', active: location.pathname.startsWith('/dashboard/hmo/lab-results'), badge: labReadyCount }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

import React from "react";
import { LuBedDouble, LuHistory, LuInbox, LuLayoutDashboard, LuUsers } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useNotifications } from "@/contexts/NotificationContext";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount } = useNotifications();

  const isOnIncoming = location.pathname.startsWith('/dashboard/sonographer/incoming');
  const isOnPatients = location.pathname === '/dashboard/sonographer/patients';

  const menuItems = [
    { icon: LuLayoutDashboard, label: "Dashboard", path: "/dashboard/sonographer", active: location.pathname === "/dashboard/sonographer" },
    { icon: LuInbox, label: "Incoming", path: "/dashboard/sonographer/incoming", active: isOnIncoming, badge: incomingCount },
    { icon: LuUsers, label: "Patients", path: "/dashboard/sonographer/patients", active: isOnPatients },
    { icon: LuBedDouble, label: "Admitted", path: "/dashboard/sonographer/admitted", count: "admitted", active: location.pathname.startsWith("/dashboard/sonographer/admitted") },
    { icon: LuHistory, label: "Scan History", path: "/dashboard/sonographer/scan-history", active: location.pathname.startsWith("/dashboard/sonographer/scan-history") },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

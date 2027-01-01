import React from "react";
import { LuBedDouble, LuHistory, LuInbox, LuLayoutDashboard, LuPackage, LuTestTubes, LuUsers } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useNotifications } from '@/contexts/NotificationContext';
import SidebarShell from "@/components/common/shell/SidebarShell";

const LaboratorySidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
    const { incomingCount } = useNotifications();
  



  const isOnIncoming = location.pathname === '/dashboard/laboratory/incoming' || location.pathname.startsWith('/dashboard/laboratory/patient-details');

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/dashboard/laboratory",
      active: location.pathname === "/dashboard/laboratory",
    },
    {
      icon: LuInbox,
      label: "Incoming",
      path: "/dashboard/laboratory/incoming",
      active: isOnIncoming,
      badge: incomingCount,
    },
    {
      icon: LuBedDouble,
      label: "Admitted",
      path: "/dashboard/laboratory/admitted",
      count: "admitted",
      active: location.pathname.startsWith("/dashboard/laboratory/admitted"),
    },
    {
      icon: LuUsers,
      label: "Patients",
      path: "/dashboard/laboratory/patients",
      active: location.pathname.startsWith("/dashboard/laboratory/patients"),
    },
    {
      icon: LuTestTubes,
      label: "Ordered Lab",
      path: "/dashboard/laboratory/ordered",
      active: location.pathname === "/dashboard/laboratory/ordered",
    },
    {
      icon: LuPackage,
      label: "Inventory&Stocks",
      path: "/dashboard/laboratory/inventory&stocks",
      active: location.pathname === "/dashboard/laboratory/inventory&stocks",
    },
    {
      icon: LuHistory,
      label: "Lab Results History",
      path: "/dashboard/laboratory/results/history",
      active: location.pathname === "/dashboard/laboratory/results/history",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default LaboratorySidebar;

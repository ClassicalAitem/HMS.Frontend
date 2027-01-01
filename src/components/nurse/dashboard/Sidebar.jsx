import React from "react";
import { LuBedDouble, LuCalendarClock, LuFlaskConical, LuInbox, LuLayoutDashboard, LuListTodo } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useNotifications } from "@/contexts/NotificationContext";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount, labReadyCount } = useNotifications();

  const fromIncoming = location.state && location.state.from === "incoming";
  const isIncomingActive =
    fromIncoming || location.pathname.startsWith("/dashboard/nurse/incoming");
  const isAdmittedActive =
    location.pathname.startsWith("/dashboard/nurse/admitted") ||
    location.pathname.startsWith("/dashboard/nurse/admittedList");

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/dashboard/nurse",
      active: location.pathname === "/dashboard/nurse",
    },
    {
      icon: LuInbox,
      label: "Incoming",
      path: "/dashboard/nurse/incoming",
      active: isIncomingActive,
      badge: incomingCount,
    },
    {
      icon: LuBedDouble,
      label: "Admission",
      path: "/dashboard/nurse/admitted",
      count: "admitted",
      active: isAdmittedActive,
    },
   
   
    {
      icon: LuFlaskConical,
      label: "Lab Results",
      path: "/dashboard/nurse/lab-results",
      active: location.pathname.startsWith("/dashboard/nurse/lab-results"),
      badge: labReadyCount,
    },
    {
      icon: LuCalendarClock,
      label: "Appointments",
      path: "/dashboard/nurse/appointments",
      active: location.pathname.startsWith("/dashboard/nurse/appointments"),
    },
    {
      icon: LuListTodo,
      label: "Assigned Tasks",
      path: "/dashboard/nurse/assignedTask",
      count: "tasks",
      active: location.pathname.startsWith("/dashboard/nurse/assignedTask"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

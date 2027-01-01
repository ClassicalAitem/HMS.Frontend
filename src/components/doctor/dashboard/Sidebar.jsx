import React from "react";
import { LuBedDouble, LuCalendarClock, LuFlaskConical, LuInbox, LuLayoutDashboard, LuListTodo, LuUserCheck } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useNotifications } from "@/contexts/NotificationContext";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount, labReadyCount } = useNotifications();

  const fromIncoming = location.state && location.state.from === "incoming";
  const isIncomingActive =
    fromIncoming || location.pathname.startsWith("/dashboard/doctor/incoming");
  const isAdmittedActive =
    location.pathname.startsWith("/dashboard/doctor/admitted") ||
    location.pathname.startsWith("/dashboard/doctor/admittedPatients");

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/dashboard/doctor",
      active: location.pathname === "/dashboard/doctor",
    },
    {
      icon: LuInbox,
      label: "Incoming",
      path: "/dashboard/doctor/incoming",
      active: isIncomingActive,
      badge: isIncomingActive ? 0 : incomingCount,
    },
    {
      icon: LuBedDouble,
      label: "Admission",
      path: "/dashboard/doctor/admitted",
      count: "admitted",
      active: isAdmittedActive,
    },
    {
      icon: LuListTodo,
      label: "Nurse Tasks",
      path: "/dashboard/doctor/assign-task",
      active: location.pathname === "/dashboard/doctor/assign-task",
    },
    {
      icon: LuFlaskConical,
      label: "Lab results",
      path: "/dashboard/doctor/lab-results",
      active: location.pathname.startsWith("/dashboard/doctor/lab-results"),
      badge: labReadyCount,
    },
    {
      icon: LuUserCheck,
      label: "Attended Today",
      path: "/dashboard/doctor/attended-today",
      active: location.pathname === "/dashboard/doctor/attended-today",
    },
    {
      icon: LuCalendarClock,
      label: "Appointments",
      path: "/dashboard/doctor/appointments",
      active: location.pathname.startsWith("/dashboard/doctor/appointments"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

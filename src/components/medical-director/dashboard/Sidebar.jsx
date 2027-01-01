import React from "react";
import { LuBadgeCheck, LuBedDouble, LuCalendarClock, LuFlaskConical, LuInbox, LuLayoutDashboard, LuListTodo, LuTriangleAlert, LuUserCheck, LuUsers } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useNotifications } from "@/contexts/NotificationContext";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount, labReadyCount } = useNotifications();

  const fromIncoming = location.state && location.state.from === "incoming";
  const isIncomingActive =
    fromIncoming || location.pathname.startsWith("/dashboard/medical-director/incoming");
  const isAdmittedActive =
    location.pathname.startsWith("/dashboard/medical-director/admitted") ||
    location.pathname.startsWith("/dashboard/medical-director/admittedPatients");

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/dashboard/medical-director",
      active: location.pathname === "/dashboard/medical-director",
    },
    {
      icon: LuInbox,
      label: "Incoming",
      path: "/dashboard/medical-director/incoming",
      active: isIncomingActive,
      badge: isIncomingActive ? 0 : incomingCount,
    },
    {
      icon: LuBedDouble,
      label: "Admission",
      path: "/dashboard/medical-director/admitted",
      count: "admitted",
      active: isAdmittedActive,
    },
    {
      icon: LuListTodo,
      label: "Nurse Tasks",
      path: "/dashboard/medical-director/assign-task",
      active: location.pathname === "/dashboard/medical-director/assign-task",
    },
    {
      icon: LuBadgeCheck,
      label: "Approvals",
      path: "/dashboard/medical-director/approvals",
      active: location.pathname.startsWith("/dashboard/medical-director/approvals"),
    },
    {
      icon: LuUserCheck,
      label: "Attended Today",
      path: "/dashboard/medical-director/attended-today",
      active: location.pathname === "/dashboard/medical-director/attended-today",
    },
    {
      icon: LuCalendarClock,
      label: "Appointments",
      path: "/dashboard/medical-director/appointments",
      active: location.pathname === "/dashboard/medical-director/appointments",
    },
    {
      icon: LuUsers,
      label: "Patients",
      path: "/dashboard/medical-director/patients",
      active:
        (!fromIncoming && location.pathname.startsWith("/dashboard/medical-director/antenatal-records")) ||
        location.pathname === "/dashboard/medical-director/patients" ||
        location.pathname.startsWith("/dashboard/medical-director/patient"),
    },
    {
      icon: LuFlaskConical,
      label: "Lab results",
      path: "/dashboard/medical-director/labResults",
      active: location.pathname.startsWith("/dashboard/medical-director/labResults"),
      badge: labReadyCount,
    },
    {
      icon: LuTriangleAlert,
      label: "Critical results",
      path: "/critical-results",
      active: location.pathname === "/critical-results",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

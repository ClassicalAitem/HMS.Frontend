import React from "react";
import { useLocation } from "react-router-dom";
import { FaThLarge, FaUserCheck, FaBed } from "react-icons/fa";
import { FaVials } from "react-icons/fa6";
import { RiArrowLeftRightFill } from "react-icons/ri";
import { TbCalendarPlus } from "react-icons/tb";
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
      icon: FaThLarge,
      label: "Dashboard",
      path: "/dashboard/doctor",
      active: location.pathname === "/dashboard/doctor",
    },
    {
      icon: RiArrowLeftRightFill,
      label: "Incoming",
      path: "/dashboard/doctor/incoming",
      active: isIncomingActive,
      badge: isIncomingActive ? 0 : incomingCount,
    },
    {
      icon: FaBed,
      label: "Admission",
      path: "/dashboard/doctor/admitted",
      active: isAdmittedActive,
    },
    {
      icon: FaVials,
      label: "Lab results",
      path: "/dashboard/doctor/lab-results",
      active: location.pathname.startsWith("/dashboard/doctor/lab-results"),
      badge: labReadyCount,
    },
    {
      icon: FaUserCheck,
      label: "Attended Today",
      path: "/dashboard/doctor/attended-today",
      active: location.pathname === "/dashboard/doctor/attended-today",
    },
    {
      icon: TbCalendarPlus,
      label: "Appointments",
      path: "/dashboard/doctor/appointments",
      active: location.pathname.startsWith("/dashboard/doctor/appointments"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

import React from "react";
import { useLocation } from "react-router-dom";
import { FaThLarge, FaBed, FaClipboardList } from "react-icons/fa";
import { RiArrowLeftRightFill } from "react-icons/ri";
import { FaVials } from "react-icons/fa6";
import { TbCalendarPlus } from "react-icons/tb";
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
      icon: FaThLarge,
      label: "Dashboard",
      path: "/dashboard/nurse",
      active: location.pathname === "/dashboard/nurse",
    },
    {
      icon: RiArrowLeftRightFill,
      label: "Incoming",
      path: "/dashboard/nurse/incoming",
      active: isIncomingActive,
      badge: incomingCount,
    },
    {
      icon: FaBed,
      label: "Admission",
      path: "/dashboard/nurse/admitted",
      active: isAdmittedActive,
    },
   
   
    {
      icon: FaVials,
      label: "Lab Results",
      path: "/dashboard/nurse/lab-results",
      active: location.pathname.startsWith("/dashboard/nurse/lab-results"),
      badge: labReadyCount,
    },
    {
      icon: TbCalendarPlus,
      label: "Appointments",
      path: "/dashboard/nurse/appointments",
      active: location.pathname.startsWith("/dashboard/nurse/appointments"),
    },
    {
      icon: FaClipboardList,
      label: "Assigned Tasks",
      path: "/dashboard/nurse/assignedTask",
      active: location.pathname.startsWith("/dashboard/nurse/assignedTask"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

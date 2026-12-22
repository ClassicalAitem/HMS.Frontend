import React from "react";
import { useLocation } from "react-router-dom";
import { FaThLarge, FaUsers, FaUserCheck, FaBed, FaClipboardCheck, FaExclamationTriangle } from "react-icons/fa";
import { FaVials } from "react-icons/fa6";
import { RiArrowLeftRightFill } from "react-icons/ri";
import { IoReceiptOutline } from "react-icons/io5";
import { TbCalendarPlus } from "react-icons/tb";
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
      icon: FaThLarge,
      label: "Dashboard",
      path: "/dashboard/medical-director",
      active: location.pathname === "/dashboard/medical-director",
    },
    {
      icon: RiArrowLeftRightFill,
      label: "Incoming",
      path: "/dashboard/medical-director/incoming",
      active: isIncomingActive,
      badge: isIncomingActive ? 0 : incomingCount,
    },
    {
      icon: FaBed,
      label: "Admission",
      path: "/dashboard/medical-director/admitted",
      active: isAdmittedActive,
    },
    {
      icon: FaClipboardCheck,
      label: "Approvals",
      path: "/dashboard/medical-director/approvals",
      active: location.pathname.startsWith("/dashboard/medical-director/approvals"),
    },
    {
      icon: FaUserCheck,
      label: "Attended Today",
      path: "/dashboard/medical-director/attended-today",
      active: location.pathname === "/dashboard/medical-director/attended-today",
    },
    {
      icon: TbCalendarPlus,
      label: "Appointments",
      path: "/dashboard/medical-director/appointments",
      active: location.pathname === "/dashboard/medical-director/appointments",
    },
    {
      icon: FaUsers,
      label: "Patients",
      path: "/dashboard/medical-director/patients",
      active:
        (!fromIncoming && location.pathname.startsWith("/dashboard/medical-director/antenatal-records")) ||
        location.pathname === "/dashboard/medical-director/patients" ||
        location.pathname.startsWith("/dashboard/medical-director/patient"),
    },
    {
      icon: FaVials,
      label: "Lab results",
      path: "/dashboard/medical-director/labResults",
      active: location.pathname.startsWith("/dashboard/medical-director/labResults"),
      badge: labReadyCount,
    },
    {
      icon: FaExclamationTriangle,
      label: "Critical results",
      path: "/critical-results",
      active: location.pathname === "/critical-results",
    },
    {
      icon: IoReceiptOutline,
      label: "Payment Records",
      path: "/dashboard/medical-director/payment-records",
      active: location.pathname.startsWith("/dashboard/medical-director/payment-records"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

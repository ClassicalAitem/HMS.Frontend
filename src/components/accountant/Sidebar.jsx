import React from "react";
import { useLocation } from "react-router-dom";
import { FaThLarge, FaMoneyBillWave, FaReceipt, FaBoxes, FaBook, FaUsers, FaHandHoldingUsd } from "react-icons/fa";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: FaThLarge,
      label: "Dashboard",
      path: "/accountant/dashboard",
      active: location.pathname === "/accountant/dashboard",
    },
    {
      icon: FaMoneyBillWave,
      label: "Revenue & Channels",
      path: "/accountant/revenue",
      active: location.pathname === "/accountant/revenue",
    },
    {
      icon: FaReceipt,
      label: "Expenses",
      path: "/accountant/expenses",
      active: location.pathname === "/accountant/expenses",
    },
    {
      icon: FaHandHoldingUsd,
      label: "Owed to Patients",
      path: "/accountant/owed",
      active: location.pathname === "/accountant/owed",
    },
    {
      icon: FaBook,
      label: "Account Ledger",
      path: "/accountant/ledger",
      active: location.pathname === "/accountant/ledger",
    },
    {
      icon: FaUsers,
      label: "Patients & Dependants",
      path: "/accountant/patients",
      active: location.pathname.startsWith("/accountant/patients"),
    },
    {
      icon: FaBoxes,
      label: "Drugs & Consumables",
      path: "/accountant/inventory-balance",
      active: location.pathname === "/accountant/inventory-balance",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

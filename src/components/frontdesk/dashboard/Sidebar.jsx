import React from 'react';
import { SlCalender } from "react-icons/sl";
import { IoReceiptOutline } from "react-icons/io5";
import { MdOutlineDashboard, MdFormatListBulletedAdd } from "react-icons/md";
import { GoPerson } from "react-icons/go";
import { useLocation } from 'react-router-dom';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();



  const menuItems = [
    {
      icon: MdOutlineDashboard,
      label: 'Dashboard',
      path: '/frontdesk/dashboard',
      active: location.pathname === '/frontdesk/dashboard'
    },
    {
      icon: GoPerson,
      label: 'Patients',
      path: '/frontdesk/patients',
      active: location.pathname.startsWith('/frontdesk/patients')
    },
    {
      icon: GoPerson,
      label: 'OPD Patients',
      path: '/frontdesk/opd-patients',
      active: location.pathname.startsWith('/frontdesk/opd-patients')
    },
    {
      icon: MdFormatListBulletedAdd,
      label: 'Registration',
      path: '/frontdesk/registration',
      active: location.pathname === '/frontdesk/registration'
    },
    {
      icon: SlCalender,
      label: 'Appointments',
      path: '/frontdesk/appointments',
      active: location.pathname === '/frontdesk/appointments'
    },
    {
      icon: IoReceiptOutline,
      label: 'Payment Records',
      path: '/frontdesk/payment-records',
      active: location.pathname === '/frontdesk/payment-records'
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;

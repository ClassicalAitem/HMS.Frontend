import React from 'react';
import BaseRoleLayout from '@/layouts/common/BaseRoleLayout';
import { Sidebar } from '@/components/admin/dashboard';
import SuperAdminLayout from '@/layouts/superadmin/SuperAdminLayout';
import { useAppSelector } from '@/store/hooks';
import { normalizeRole } from '@/utils/rolePaths';

const AdminLayout = ({ children }) => {
  const user = useAppSelector((state) => state.auth.user);
  // The super admin can open these pages too, with their own menu.
  if (['super-admin', 'developer'].includes(normalizeRole(user))) return <SuperAdminLayout>{children}</SuperAdminLayout>;
  return <BaseRoleLayout Sidebar={Sidebar}>{children}</BaseRoleLayout>;
};

export default AdminLayout;

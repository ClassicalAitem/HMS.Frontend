import React, { useMemo } from 'react';
import { loginPath } from '@/utils/loginPath';
import { Navigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '../../store/hooks';
import { isTokenExpired } from '@/utils/serverClock';

const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { isAuthenticated, user, needsPasswordChange } = useAppSelector((state) => state.auth);
  const location = useLocation();


  const token = useAppSelector((state) => state.auth.token);
  const isExpired = useMemo(() => isTokenExpired(token), [token]);

  if (isExpired) {
    return <Navigate to={loginPath()} state={{ from: location }} replace />;
  }

  // If not authenticated, redirect to login
  if (!isAuthenticated) {
    return <Navigate to={loginPath()} state={{ from: location }} replace />;
  }

  // If user needs to change password, redirect to change password page
  if (needsPasswordChange) {
    return <Navigate to="/change-password" replace />;
  }

  // If no specific roles required, just check authentication
  if (allowedRoles.length === 0) {
    return children;
  }

  // If authenticated but role not allowed, redirect to appropriate dashboard
  const userRole = String(user?.role || user?.accountType || '').trim().toLowerCase();
  const normalizedAllowed = allowedRoles.map(r => String(r).trim().toLowerCase());

  // Developers can open every page a super admin can
  const isAllowed = normalizedAllowed.includes(userRole)
    || (userRole === 'developer' && normalizedAllowed.includes('super-admin'));

  if (!isAllowed) {
    // Redirect to user's default dashboard based on role
    const roleRoutes = {
      'frontdesk': '/frontdesk/dashboard',
      'front-desk': '/frontdesk/dashboard', // Handle backend role format
      'nurse': '/dashboard/nurse',
      'doctor': '/dashboard/doctor',
      'medical-director': '/dashboard/medical-director', // Medical director uses doctor dashboard
      'admin': '/dashboard/admin',
      'super-admin': '/dashboard/superadmin',
      'developer': '/developer/health',
      'it-support': '/developer/health',
      'cashier': '/cashier/dashboard',
      'pharmacist': '/dashboard/pharmacist',
      'surgeon': '/dashboard/surgeon',
      'medical-laboratory': '/dashboard/laboratory',
      'medicallaboratory': '/dashboard/laboratory',
      'medical laboratory': '/dashboard/laboratory',
      'lab-technician': '/dashboard/laboratory',
      'labtechnician': '/dashboard/laboratory',
      'laboratory': '/dashboard/laboratory',
      'sonographer': '/dashboard/sonographer',
      'human-resource': '/dashboard/hr',
      'hr': '/dashboard/hr',
    };
    
    const roleOrType = userRole || 'frontdesk';
    const defaultRoute = roleRoutes[roleOrType] || '/frontdesk/dashboard';
    return <Navigate to={defaultRoute} replace />;
  }

  return children;
};

export default ProtectedRoute;


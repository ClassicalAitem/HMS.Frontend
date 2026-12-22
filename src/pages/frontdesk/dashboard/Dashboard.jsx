import React, { useState, useEffect, useCallback } from 'react';
import { FrontdeskLayout } from '@/layouts/frontdesk';
import { 
  RecentlyAttendedPatients
} from '@/components/frontdesk';
import KolakLoader from '@/components/common/KolakLoader';
import { Link } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { 
  FaUserPlus, 
  FaCalendarPlus, 
  FaUsers, 
  FaUserCheck, 
  FaCalendarCheck, 
  FaHospitalUser,
  FaReceipt
} from 'react-icons/fa';
import { PageIntro, StatGrid } from '@/components/common/shell/PageParts';
import metricsAPI from '@/services/api/metricsAPI';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';

const FrontdeskDashboard = () => {
  const { user, isLoading: authLoading } = useAppSelector((state) => state.auth);
  const [statsLoading, setStatsLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    totalPatients: 0,
    registeredToday: 0,
    upcomingAppointments: 0,
    attendedToday: 0,
  });

  const fetchDashboardStats = useCallback(async () => {
    try {
      setStatsLoading(true);
      const res = await metricsAPI.getOverallMetrics({ type: 'frontdesk' });
      const data = res?.data || res;
      if (data) {
        setMetrics({
          totalPatients: data.totalPatients || 0,
          registeredToday: data.registeredToday || 0,
          attendedToday: data.attendedToday || 0,
          upcomingAppointments: data.upcomingAppointments || 0,
        });
      }
    } catch (err) {
      console.error('Failed to load frontdesk dashboard metrics:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardStats();
  }, [fetchDashboardStats]);

  const officerName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Front Desk Officer';
  const currentDateStr = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <FrontdeskLayout>
      {authLoading && <KolakLoader fullscreen />}

      <div className="space-y-6">
        <PageIntro
          title={`Welcome, ${officerName}`}
          subtitle={currentDateStr}
          actions={
            <>
              <Link to="/frontdesk/payment-records" className="btn btn-ghost"><FaReceipt /> Payment records</Link>
              <Link to="/frontdesk/appointments" className="btn btn-outline btn-primary"><FaCalendarPlus /> Appointments</Link>
              <Link to="/frontdesk/registration" className="btn btn-primary"><FaUserPlus /> New patient</Link>
            </>
          }
        />

        <StatGrid
          loading={statsLoading}
          stats={[
            { label: 'Total patients', value: metrics.totalPatients, hint: 'Primary and dependants', icon: FaUsers },
            { label: 'Registered today', value: metrics.registeredToday, hint: 'New records', icon: FaUserCheck, to: '/frontdesk/registration' },
            { label: 'Appointments', value: metrics.upcomingAppointments, hint: 'Upcoming bookings', icon: FaCalendarCheck, to: '/frontdesk/appointments' },
            { label: 'Attended today', value: metrics.attendedToday, hint: 'Checked in and seen', icon: FaHospitalUser },
          ]}
        />

        {/* Recently Attended To Patients Table */}
        <div className="w-full">
          <RecentlyAttendedPatients />
        </div>
      </div>
    </FrontdeskLayout>
  );
};

export default FrontdeskDashboard;

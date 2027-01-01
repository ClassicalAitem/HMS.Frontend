import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { loginPath } from '@/utils/loginPath';
import { useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { connectSocket, disconnectSocket, getSocket } from '@/services/socket';
import { getQueueCount } from '@/services/api/notificationAPI';
import { getOpenTaskCount } from '@/services/api/taskAPI';
import { getAdmittedCount } from '@/services/api/admissionApi';
import { setUnreadChats } from '@/components/common/shell/shellStore';
import { getPatients } from '@/services/api/patientsAPI';
import { getDependants } from '@/services/api/dependantAPI';
import { showErrorToast } from '@/utils/errorHandler';
import toast from 'react-hot-toast';
import { getAlertLink } from '@/utils/alertLink';
import { getAlertSender } from '@/utils/alertSender';
import { markPatientOpened } from '@/utils/openedPatient';
import PushNotificationPrompt from '@/components/common/PushNotificationPrompt';

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const location = useLocation();
  const navigate = useNavigate();
  // A ref, so moving between pages does not reconnect the socket below.
  const navigateRef = useRef(navigate);
  const [incomingCount, setIncomingCount] = useState(0);
  const [labReadyCount, setLabReadyCount] = useState(0);
  const [admittedCount, setAdmittedCount] = useState(0);
  const [openTaskCount, setOpenTaskCount] = useState(0);
  const [taskUpdate, setTaskUpdate] = useState(0);
  const [admittedUpdate, setAdmittedUpdate] = useState(0);
  const [lastUpdate, setLastUpdate] = useState(Date.now());
  const [incomingUpdate, setIncomingUpdate] = useState(0);
  const [labReadyUpdate, setLabReadyUpdate] = useState(0);
  const [feed, setFeed] = useState([]);
  const roleRef = useRef(null);
  const pathnameRef = useRef(location.pathname);
  const lastLabRefreshRef = useRef(0);
  const queueDebounceRef = useRef(null);
  const admittedDebounceRef = useRef(null);
  const taskDebounceRef = useRef(null);

  // Kept in memory only, never in storage, because entries contain patient names.
  const addToFeed = useCallback((type, payload) => {
    setFeed((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        type,
        name: payload?.subjectName || 'Unknown patient',
        status: `${payload?.isCalled ? 'Called: ' : ''}${String(payload?.status || (type === 'lab' ? 'result ready' : 'incoming')).replace(/_/g, ' ')}`,
        note: payload?.reason || '',
        sender: getAlertSender(payload),
        at: Date.now(),
        read: false,
      },
      ...prev,
    ].slice(0, 30));
  }, []);
  const markFeedRead = useCallback(() => setFeed((prev) => prev.map((n) => ({ ...n, read: true }))), []);
  const clearFeed = useCallback(() => setFeed([]), []);

  const refreshQueueCount = useCallback(() => {
    const role = roleRef.current;
    if (!role) return;
    getQueueCount(role)
      .then((res) => setIncomingCount(res?.data?.count ?? 0))
      .catch((err) => showErrorToast(err, 'Unable to refresh the queue count.'));
  }, []);

  const refreshAdmittedCount = useCallback(() => {
    if (!roleRef.current) return;
    getAdmittedCount()
      .then(setAdmittedCount)
      .catch(() => {}); // The last known number stays.
  }, []);

  const refreshTaskCount = useCallback(() => {
    if (String(roleRef.current).toLowerCase().trim() !== 'nurse') return;
    getOpenTaskCount()
      .then(setOpenTaskCount)
      .catch(() => {}); // The last known number stays.
  }, []);

  const refreshLabReadyCount = useCallback(async (force = false) => {
    const normalizedRole = String(roleRef.current || '').toLowerCase().trim().replace(/[_ ]/g, '-');
    if (
      normalizedRole === 'nurse' &&
      pathnameRef.current.startsWith('/dashboard/nurse/admitted')
    ) {
      return;
    }

    const nowTime = Date.now();
    // Throttle: avoid hitting database for full 100-item arrays if fetched within last 3 minutes
    if (!force && nowTime - lastLabRefreshRef.current < 180000) {
      return;
    }
    lastLabRefreshRef.current = nowTime;

    try {
      const readyFilter = 'lab_completed,sonography_completed';
      const [patientsRes, dependantsRes] = await Promise.allSettled([
        getPatients({ status: readyFilter, limit: 100 }),
        getDependants({ status: readyFilter, limit: 100 }),
      ]);
      const patients = patientsRes.status === 'fulfilled'
        ? (Array.isArray(patientsRes.value?.data) ? patientsRes.value.data : [])
        : [];
      const dependants = dependantsRes.status === 'fulfilled'
        ? (() => {
            const raw = dependantsRes.value?.data?.data ?? dependantsRes.value?.data ?? [];
            return Array.isArray(raw) ? raw : (raw?.dependants ?? []);
          })()
        : [];
      const readyStatuses = new Set(['lab_completed', 'sonography_completed']);
      const isReady = (status) => (Array.isArray(status) ? status : [status])
        .some((value) => readyStatuses.has(String(value).toLowerCase()));

      const isToday = (dateValue) => {
        if (!dateValue) return false;
        const d = new Date(dateValue);
        const now = new Date();
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate()
        );
      };

      setLabReadyCount(
        patients.filter((patient) => isReady(patient?.status) && isToday(patient?.updatedAt || patient?.createdAt)).length +
        dependants.filter((dependant) => isReady(dependant?.status) && isToday(dependant?.updatedAt || dependant?.createdAt)).length,
      );
    } catch (error) {
      console.error('Failed to refresh lab results count:', error);
    }
  }, []);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    pathnameRef.current = location.pathname;
    const role = String(user?.role || user?.accountType || '').toLowerCase().trim().replace(/[_ ]/g, '-');
    if (
      isAuthenticated &&
      ['doctor', 'medical-director', 'nurse'].includes(role) &&
      !(role === 'nurse' && location.pathname.startsWith('/dashboard/nurse/admitted'))
    ) {
      refreshLabReadyCount();
    }
  }, [isAuthenticated, user, location.pathname, refreshLabReadyCount]);

  useEffect(() => {
    const role = user?.role || user?.accountType;
    roleRef.current = role || null;

    if (!isAuthenticated || !user || !role) {
      disconnectSocket();
      setIncomingCount(0);
      setLabReadyCount(0);
      setAdmittedCount(0);
      setOpenTaskCount(0);
      setUnreadChats(0);
      setFeed([]);
      return;
    }

    const userId = user.id || user._id;
    connectSocket({ userId, role });

    refreshQueueCount();
    refreshAdmittedCount();
    refreshTaskCount();
    const normalizedRole = String(role).toLowerCase().trim().replace(/[_ ]/g, '-');
    const isClinicalPrescriber = ['doctor', 'medical-director', 'nurse'].includes(normalizedRole);
    if (isClinicalPrescriber) {
      refreshLabReadyCount();
    }

    const socket = getSocket();

    const playChime = () => {
      try {
        const sound = new Audio('https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3');
        sound.play().catch((err) => console.error("Audio play failed:", err));
      } catch (error) {
        console.error("Audio initialization failed:", error);
      }
    };

    const viewDetailsButton = (toastId, payload, isLabResult) => {
      const link = getAlertLink(user, payload, isLabResult);
      if (!link) return null;
      return (
        <button
          type="button"
          className="btn btn-sm btn-primary mt-2 w-full"
          onClick={() => {
            toast.dismiss(toastId);
            // The pharmacist's page also covers confirming, which says nothing about where the patient is.
            if (!isLabResult && ['medical-laboratory', 'lab-technician', 'sonographer'].includes(normalizedRole)) {
              markPatientOpened(payload.subjectType, payload.subjectId);
            }
            navigateRef.current(link.path, { state: { ...link.state, alertKey: `alert-${Date.now()}` } });
          }}
        >
          View details
        </button>
      );
    };

    const handleIncoming = (payload) => {
      addToFeed('incoming', payload);
      setLastUpdate(Date.now());
      setIncomingUpdate((update) => update + 1);
      refreshQueueCount();
      if (isClinicalPrescriber) {
        refreshLabReadyCount();
      }
      if (document.visibilityState !== 'visible') return;

      const name = payload?.subjectName || "Unknown Patient";
      const status = payload?.status || "Unknown Status";

      playChime();

      toast.success(
        (t) => <div className="flex flex-col gap-1 w-full">
          <span className="font-bold text-sm border-b border-gray-500 pb-1 mb-1">
            {payload?.isCalled ? '🔔 CALLED: ' : 'New Incoming '}
            {payload?.subjectType === 'dependant' ? 'Dependant' : 'Patient'}
          </span>
          <span className="text-sm"><strong>Name:</strong> {name}</span>
          <span className="text-sm capitalize"><strong>Status:</strong> {status.replace(/_/g, ' ')}</span>
          {payload?.reason && (
            <span className="text-sm"><strong>Note:</strong> {payload.reason}</span>
          )}
          {getAlertSender(payload) && (
            <span className="text-xs italic text-gray-300 mt-1">{getAlertSender(payload)}</span>
          )}
          {viewDetailsButton(t.id, payload, false)}
        </div>,
        { duration: 20000 }
      );

    };

    // Fires when a lab or sonography result is ready for doctor/medical-director review
    const handleLabReady = (payload) => {
      addToFeed('lab', payload);
      setLastUpdate(Date.now());
      setLabReadyUpdate((update) => update + 1);
      // Increment count locally on real-time event without heavy DB re-query
      setLabReadyCount((prev) => prev + 1);
      if (document.visibilityState !== 'visible') return;

      const name = payload?.subjectName || "Unknown Patient";
      const status = payload?.status || "lab_completed";

      playChime();

      toast.success(
        (t) => <div className="flex flex-col gap-1 w-full">
          <span className="font-bold text-sm border-b border-gray-500 pb-1 mb-1">
            🧪 Lab Result Ready — {payload?.subjectType === 'dependant' ? 'Dependant' : 'Patient'}
          </span>
          <span className="text-sm"><strong>Name:</strong> {name}</span>
          <span className="text-sm capitalize"><strong>Status:</strong> {status.replace(/_/g, ' ')}</span>
          {getAlertSender(payload) && (
            <span className="text-xs italic text-gray-300 mt-1">{getAlertSender(payload)}</span>
          )}
          {viewDetailsButton(t.id, payload, true)}
        </div>,
        { duration: 20000 }
      );

    };

    socket.on('patient:incoming', handleIncoming);
    socket.on('patient:labResultReady', handleLabReady);
    const handleStatusChanged = () => {
      setLastUpdate(Date.now());
      setIncomingUpdate((update) => update + 1);

      // Debounce queue count refresh to prevent spamming server on rapid patient updates
      if (queueDebounceRef.current) clearTimeout(queueDebounceRef.current);
      queueDebounceRef.current = setTimeout(() => {
        refreshQueueCount();
      }, 1500);
    };
    // A nurse admitted or discharged someone
    const handleAdmissionChanged = () => {
      clearTimeout(admittedDebounceRef.current);
      admittedDebounceRef.current = setTimeout(() => {
        refreshAdmittedCount();
        setAdmittedUpdate((update) => update + 1);
      }, 1000);
    };
    socket.on('admission:changed', handleAdmissionChanged);

    // Nursing tasks: given, finished, opened again or removed
    const handleTaskChanged = () => {
      clearTimeout(taskDebounceRef.current);
      taskDebounceRef.current = setTimeout(() => {
        refreshTaskCount();
        setTaskUpdate((update) => update + 1);
      }, 500);
    };
    const handleTaskAssigned = (payload) => {
      if (payload?.byId === userId) return;
      addToFeed('task', { subjectName: payload?.urgent ? 'Urgent nursing task' : 'New nursing task', status: payload?.by ? `From ${payload.by}` : 'Open your tasks', reason: payload?.title });
      if (document.visibilityState !== 'visible') return;
      playChime();
      toast((t) => (
        <div className="flex w-full flex-col gap-1">
          <span className="text-sm font-bold">{payload?.urgent ? 'Urgent nursing task' : 'New nursing task'}</span>
          <span className="text-sm">{payload?.title}</span>
          {payload?.by && <span className="text-xs opacity-70">From {payload.by}</span>}
          <button
            type="button"
            className="btn btn-primary btn-sm mt-2 w-full"
            onClick={() => {
              toast.dismiss(t.id);
              navigateRef.current('/dashboard/nurse/assignedTask');
            }}
          >
            Open tasks
          </button>
        </div>
      ), { duration: 15000 });
    };
    const handleTaskDone = (payload) => {
      addToFeed('task', { subjectName: 'Nursing task done', status: payload?.by ? `By ${payload.by}` : 'Done', reason: payload?.title });
      toast.success(`${payload?.by || 'A nurse'} finished: ${payload?.title}`, { duration: 8000 });
    };
    socket.on('task:changed', handleTaskChanged);
    socket.on('task:assigned', handleTaskAssigned);
    socket.on('task:done', handleTaskDone);
    socket.on('patient:statusChanged', handleStatusChanged);
    socket.on('queue:midnight-reset', handleStatusChanged);

    // Someone whose shift ended asks HR or an admin for more time
    const handleShiftRequest = () => {
      if (!['human-resource', 'hr', 'admin', 'super-admin', 'developer'].includes(normalizedRole)) return;
      addToFeed('shift', { subjectName: 'Extra time requested', status: 'Open the rota to answer it' });
      toast('A staff member is asking for extra time after their shift. Open the rota to answer.', { id: 'shift-request', duration: 10000 });
    };
    socket.on('shift:request', handleShiftRequest);

    // The ward asks to discharge a patient who still owes money; the ward hears back when it is answered
    const handleDischargeRequest = () => {
      if (!['medical-director', 'super-admin', 'developer'].includes(normalizedRole)) return;
      addToFeed('discharge', { subjectName: 'Discharge with a balance', status: 'Open Approvals to answer it' });
      toast('The ward is asking to discharge a patient with an unpaid balance. Open Approvals to answer.', { id: 'discharge-request', duration: 10000 });
    };
    const handleDischargeDecision = (payload) => {
      const approved = payload?.status === 'approved';
      addToFeed('discharge', { subjectName: 'Discharge with a balance', status: approved ? 'Approved' : 'Declined' });
      toast(approved
        ? 'A discharge with a balance was approved. Open the patient to discharge them.'
        : 'A discharge with a balance was declined. Open the patient to see why.', { id: `discharge-decision-${payload?.admissionId}`, duration: 10000 });
    };
    socket.on('discharge:approval-requested', handleDischargeRequest);
    socket.on('discharge:approval-decided', handleDischargeDecision);

    const handleForceLogout = (payload) => {
      if (payload?.excludeUserId && String(payload.excludeUserId) === String(userId)) {
        return;
      }
      try {
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        localStorage.removeItem('persist:root');
        localStorage.removeItem('changePasswordUserId');
      } catch {}
      toast.error(payload?.reason || 'You have been logged out by Super Admin.', {
        id: 'force-logout',
      });
      disconnectSocket();
      setTimeout(() => {
        window.location.replace(loginPath());
      }, 300);
    };
    socket.on('force_logout', handleForceLogout);

    // Client-side midnight rollover scheduler
    let midnightTimer = null;
    const scheduleMidnight = () => {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      const delay = Math.max(1000, tomorrow.getTime() - now.getTime());
      midnightTimer = setTimeout(() => {
        handleStatusChanged();
        scheduleMidnight();
      }, delay);
    };
    scheduleMidnight();

    // Also refresh counts when returning to the tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleStatusChanged();
        handleAdmissionChanged();
        handleTaskChanged();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      socket.off('patient:incoming', handleIncoming);
      socket.off('patient:labResultReady', handleLabReady);
      socket.off('patient:statusChanged', handleStatusChanged);
      socket.off('admission:changed', handleAdmissionChanged);
      clearTimeout(admittedDebounceRef.current);
      socket.off('task:changed', handleTaskChanged);
      socket.off('task:assigned', handleTaskAssigned);
      socket.off('task:done', handleTaskDone);
      clearTimeout(taskDebounceRef.current);
      socket.off('queue:midnight-reset', handleStatusChanged);
      socket.off('shift:request', handleShiftRequest);
      socket.off('discharge:approval-requested', handleDischargeRequest);
      socket.off('discharge:approval-decided', handleDischargeDecision);
      socket.off('force_logout', handleForceLogout);
      if (midnightTimer) clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, user, refreshLabReadyCount, refreshQueueCount, refreshAdmittedCount, refreshTaskCount, addToFeed]);

  const clearLabReadyCount = useCallback(() => setLabReadyCount(0), []);

  return (
    <NotificationContext.Provider
      value={{
        incomingCount,
        labReadyCount,
        admittedCount,
        admittedUpdate,
        openTaskCount,
        taskUpdate,
        refreshQueueCount,
        refreshLabReadyCount,
        clearLabReadyCount,
        feed,
        unreadFeed: feed.filter((n) => !n.read).length,
        markFeedRead,
        clearFeed,
        lastUpdate,
        incomingUpdate,
        labReadyUpdate,
      }}
    >
      {children}
        <PushNotificationPrompt />
    </NotificationContext.Provider>
  );
};

// This context intentionally exports both its provider and consumer hook.
// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return ctx;
};
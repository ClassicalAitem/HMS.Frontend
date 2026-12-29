import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  FaLungs,
  FaPlay,
  FaStop,
  FaClock,
  FaCheckCircle,
  FaMoneyBillWave,
  FaHeartbeat,
  FaUserNurse,
  FaExclamationTriangle,
  FaInfoCircle,
  FaSun,
  FaBaby,
  FaPlus,
} from 'react-icons/fa';
import {
  getTimedSessionsByAdmission,
  startTimedSession,
  requestTimedSessionBilling,
  activateTimedSession,
  completeTimedSession,
  cancelTimedSession,
} from '@/services/api/timedServiceAPI';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import {
  getVitalsByPatient,
  normalizeVitalsResponse,
  getLatestVital,
} from '@/services/api/vitalsAPI';
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils';

const THERAPY_OPTIONS = [
  { value: 'oxygen', label: 'Oxygen Therapy', icon: FaLungs, defaultSetting: '4 L/min via Nasal Cannula' },
  { value: 'phototherapy', label: 'Phototherapy', icon: FaSun, defaultSetting: 'Double Surface Blue Light' },
  { value: 'incubator', label: 'Incubator Care', icon: FaBaby, defaultSetting: 'Target Temp 36.5°C' },
  { value: 'nebulization', label: 'Nebulization', icon: FaLungs, defaultSetting: 'Salbutamol 2.5mg in 3ml Normal Saline' },
  { value: 'other', label: 'Other Timed Therapy', icon: FaClock, defaultSetting: 'Continuous Monitoring' },
];

const formatCountdown = (dueAt, now) => {
  if (!dueAt) return 'Unavailable';
  const remainingSeconds = Math.ceil((new Date(dueAt).getTime() - now) / 1000);
  if (remainingSeconds <= 0) return 'Charge due';

  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
};

export const TimedTherapyTab = ({
  patientId,
  dependantId,
  admissionId,
  isNurse = false,
  isDoctor = false,
  // Stopping a therapy that is still running stays possible: it ends the charges.
  readOnly = false,
}) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [serviceCharges, setServiceCharges] = useState([]);
  const [loadingCharges, setLoadingCharges] = useState(false);
  const [now, setNow] = useState(Date.now());
  const notifiedDueCycles = useRef(new Set());

  // Modal states
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [sessionToComplete, setSessionToComplete] = useState(null);
  const [emergencyTarget, setEmergencyTarget] = useState(null);
  const [emergencyReason, setEmergencyReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states for Starting a session
  const [startForm, setStartForm] = useState({
    serviceType: 'oxygen',
    serviceChargeId: '',
    emergencyOverride: false,
    emergencyReason: '',
    flowRateOrSettings: '4 L/min via Nasal Cannula',
    targetGoal: '',
    instructions: '',
    notes: '',
    startVitals: {
      bp: '',
      pulse: '',
      spo2: '',
      temperature: '',
      respiratoryRate: '',
    },
  });

  // Form states for Completing a session
  const [completeForm, setCompleteForm] = useState({
    endVitals: {
      bp: '',
      pulse: '',
      spo2: '',
      temperature: '',
      respiratoryRate: '',
    },
    discontinuationReason: 'Patient stable on room air',
    notes: '',
  });

  // Keep the 24-hour countdown and due alerts current.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadSessions = useCallback(async () => {
    if (!admissionId) return;
    try {
      setLoading(true);
      const data = await getTimedSessionsByAdmission(admissionId);
      setSessions(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load timed sessions', err);
      toast.error(err.response?.data?.message || 'Failed to load therapy sessions');
    } finally {
      setLoading(false);
    }
  }, [admissionId]);

  useEffect(() => {
    loadSessions();
    const refresh = setInterval(loadSessions, 60000);
    return () => clearInterval(refresh);
  }, [loadSessions]);

  const loadLatestVitals = async () => {
    if (!patientId) return;
    try {
      const res = await getVitalsByPatient(
        patientId,
        dependantId ? { dependantId } : {}
      );
      const list = normalizeVitalsResponse(res);
      const getVitalDependantId = (vital) => {
        const dependant = vital?.dependantId || vital?.dependant;
        return typeof dependant === 'object'
          ? dependant?._id || dependant?.id || ''
          : dependant || '';
      };
      const scoped = dependantId
        ? list.filter((vital) => String(getVitalDependantId(vital)) === String(dependantId))
        : list.filter((vital) => !getVitalDependantId(vital));
      const latest = getLatestVital(scoped);
      if (latest) {
        setStartForm((prev) => ({
          ...prev,
          startVitals: {
            bp: latest.bp ? String(latest.bp) : '',
            pulse: latest.pulse != null ? String(latest.pulse) : '',
            spo2: latest.spo2 != null ? String(latest.spo2) : '',
            temperature: latest.temperature != null ? String(latest.temperature) : '',
            respiratoryRate: latest.respiratoryRate != null ? String(latest.respiratoryRate) : '',
          },
        }));
      }
    } catch (err) {
      console.warn('Could not load latest patient vitals', err);
    }
  };

  useEffect(() => {
    loadLatestVitals();
  }, [patientId, dependantId]);

  // Load the superadmin-configured 24-hour therapy charges
  useEffect(() => {
    const loadCharges = async () => {
      try {
        setLoadingCharges(true);
        const res = await getServiceCharges();
        const list = res?.data?.data || res?.data || res || [];
        if (Array.isArray(list)) {
          setServiceCharges(list);
        }
      } catch (err) {
        console.error('Could not load service charges', err);
        toast.error(err.response?.data?.message || 'Could not load therapy service charges');
      } finally {
        setLoadingCharges(false);
      }
    };
    loadCharges();
  }, []);

  const availableTherapyCharges = useMemo(
    () =>
      serviceCharges.filter(
        (charge) =>
          String(charge.category || '').toLowerCase() === 'therapy' &&
          String(charge.status || '').toLowerCase() === 'active' &&
          charge.isBillable === true &&
          Number(charge.amount) > 0
      ),
    [serviceCharges]
  );

  const selectedTherapyCharge = useMemo(
    () =>
      availableTherapyCharges.find(
        (charge) => String(charge.id || charge._id) === String(startForm.serviceChargeId)
      ),
    [availableTherapyCharges, startForm.serviceChargeId]
  );

  const handleServiceTypeChange = (type) => {
    const opt = THERAPY_OPTIONS.find((t) => t.value === type) || THERAPY_OPTIONS[0];

    setStartForm((prev) => ({
      ...prev,
      serviceType: type,
      serviceChargeId: '',
      flowRateOrSettings: opt.defaultSetting,
      targetGoal: '',
    }));
  };

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.status === 'active'),
    [sessions]
  );
  const pendingPaymentSessions = useMemo(
    () => sessions.filter((s) => s.status === 'pending_payment'),
    [sessions]
  );
  const renewalDueSessions = useMemo(
    () => sessions.filter((s) => s.status === 'renewal_due'),
    [sessions]
  );
  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed' || s.status === 'cancelled'),
    [sessions]
  );

  useEffect(() => {
    activeSessions.forEach((session) => {
      if (!session.nextChargeAt || new Date(session.nextChargeAt).getTime() > now) return;
      const dueCycleKey = `${session._id || session.id}:${new Date(session.nextChargeAt).toISOString()}`;
      if (notifiedDueCycles.current.has(dueCycleKey)) return;
      notifiedDueCycles.current.add(dueCycleKey);
      toast.error(`${session.serviceName}: 24-hour charge is due. Therapy remains active.`);
    });
  }, [activeSessions, now]);

  const handleStartSubmit = async (e) => {
    e.preventDefault();
    if (!admissionId || !patientId) {
      toast.error('Missing admission or patient context');
      return;
    }
    if (!selectedTherapyCharge) {
      toast.error('Select an active Therapy service charge before starting');
      return;
    }
    try {
      setIsSubmitting(true);
      const response = await startTimedSession({
        patientId,
        dependantId: dependantId || undefined,
        admissionId,
        ...startForm,
      });
      toast.success(response?.message || `${selectedTherapyCharge.service} is awaiting payment before starting.`);
      setIsStartModalOpen(false);
      setStartForm((prev) => ({ ...prev, emergencyOverride: false, emergencyReason: '' }));
      loadSessions();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start session');
      await loadSessions();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestBilling = async (session) => {
    try {
      setIsSubmitting(true);
      const response = await requestTimedSessionBilling(session._id || session.id);
      toast.success(response?.message || '24-hour payment bill created.');
      await loadSessions();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create the therapy payment bill');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivateSession = async (session, emergency = false, reason = '') => {
    try {
      setIsSubmitting(true);
      const response = await activateTimedSession(session._id || session.id, {
        emergencyOverride: emergency,
        ...(emergency && { emergencyReason: reason }),
      });
      toast.success(response?.message || 'Therapy block activated.');
      setEmergencyTarget(null);
      setEmergencyReason('');
      await loadSessions();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not activate the therapy block');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!sessionToComplete) return;

    try {
      setIsSubmitting(true);
      const response = await completeTimedSession(sessionToComplete._id || sessionToComplete.id, completeForm);
      toast.success(response?.message || 'Therapy session stopped.');
      setSessionToComplete(null);
      loadSessions();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete session');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-base-100 border border-base-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-info/10 text-info flex items-center justify-center text-xl shrink-0">
            <FaLungs />
          </div>
          <div>
            <h3 className="font-bold text-base sm:text-lg text-base-content flex items-center gap-2">
              Oxygen & Continuous Therapies
              {activeSessions.length > 0 && (
                <span className="badge badge-success badge-sm animate-pulse text-white font-semibold">
                  {activeSessions.length} Running
                </span>
              )}
            </h3>
            <p className="text-xs text-base-content/60">
              Track therapy settings and billable 24-hour service-charge blocks.
            </p>
          </div>
        </div>

        {(isNurse || isDoctor) && (
          <button
            onClick={() => {
              handleServiceTypeChange('oxygen');
              setStartForm((prev) => ({ ...prev, emergencyOverride: false, emergencyReason: '' }));
              loadLatestVitals();
              setIsStartModalOpen(true);
            }}
            className="btn btn-sm btn-primary rounded-xl gap-2 font-medium shadow-sm hover:shadow"
          >
            <FaPlus className="w-3.5 h-3.5" /> Start Therapy Session
          </button>
        )}
      </div>

      {pendingPaymentSessions.length > 0 && (
        <section className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/70">
            Awaiting Payment Before Start ({pendingPaymentSessions.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingPaymentSessions.map((session) => {
              const cycle = session.billingCycles?.find((item) => item.cycleNumber === 1);
              const cleared = ['paid', 'approved'].includes(cycle?.paymentStatus);
              return (
                <div key={session._id || session.id} className="card bg-base-100 border border-warning/40 shadow-sm p-4 rounded-2xl">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h5 className="font-bold text-sm">{session.serviceName}</h5>
                      <p className="text-xs text-base-content/60 mt-1">{session.flowRateOrSettings || 'Continuous therapy'}</p>
                      <p className="text-xs mt-2">
                        24-hour block: <strong>₦{Number(session.chargeAmount || 0).toLocaleString()}</strong>
                        {' · '}
                        Payment: <strong className={cleared ? 'text-success' : 'text-warning'}>
                          {cleared ? cycle.paymentStatus : cycle?.billId ? 'pending' : 'bill unavailable'}
                        </strong>
                      </p>
                    </div>
                    <span className="badge badge-warning badge-outline">Not started</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {!readOnly && !cycle?.billId && (
                      <button
                        type="button"
                        onClick={() => handleRequestBilling(session)}
                        disabled={isSubmitting}
                        className="btn btn-sm btn-outline btn-primary rounded-xl"
                      >
                        Create / Retry Bill
                      </button>
                    )}
                    {!readOnly && cleared && (
                      <button
                        type="button"
                        onClick={() => handleActivateSession(session)}
                        disabled={isSubmitting}
                        className="btn btn-sm btn-primary rounded-xl"
                      >
                        <FaPlay /> Start 24-hour Block
                      </button>
                    )}
                    {(isNurse || isDoctor) && !cleared && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmergencyTarget(session);
                          setEmergencyReason('');
                        }}
                        disabled={isSubmitting}
                        className="btn btn-sm btn-error btn-outline rounded-xl"
                      >
                        Emergency Start
                      </button>
                    )}
                  </div>
                  {cycle?.emergencyOverride && (
                    <p className="text-xs text-error mt-2">Emergency override: {cycle.emergencyReason}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {renewalDueSessions.length > 0 && (
        <section className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-warning flex items-center gap-2">
            <FaExclamationTriangle /> 24-hour Block Expired — Clinical Review Required ({renewalDueSessions.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renewalDueSessions.map((session) => {
              const nextCycleNumber = Number(session.activeCycleNumber || 0) + 1;
              const cycle = session.billingCycles?.find((item) => item.cycleNumber === nextCycleNumber);
              const cleared = ['paid', 'approved'].includes(cycle?.paymentStatus);
              return (
                <div key={session._id || session.id} className="card bg-base-100 border-2 border-warning/50 shadow-sm p-4 rounded-2xl">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h5 className="font-bold text-sm">{session.serviceName}</h5>
                      <p className="text-xs text-base-content/60 mt-1">
                        Block {session.activeCycleNumber} ended {session.renewalDueAt ? formatNigeriaDateTimeShort(session.renewalDueAt) : ''}
                      </p>
                      <p className="text-xs mt-2">
                        Next block: <strong>₦{Number(session.chargeAmount || 0).toLocaleString()}</strong>
                        {' · '}
                        Payment: <strong className={cleared ? 'text-success' : 'text-warning'}>
                          {cleared ? cycle.paymentStatus : cycle?.billId ? 'pending' : 'bill not requested'}
                        </strong>
                      </p>
                    </div>
                    <span className="badge badge-warning">Renewal due</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {!readOnly && !cycle?.billId && (
                      <button
                        type="button"
                        onClick={() => handleRequestBilling(session)}
                        disabled={isSubmitting}
                        className="btn btn-sm btn-outline btn-primary rounded-xl"
                      >
                        Create Renewal Bill
                      </button>
                    )}
                    {!readOnly && cleared && (
                      <button
                        type="button"
                        onClick={() => handleActivateSession(session)}
                        disabled={isSubmitting}
                        className="btn btn-sm btn-primary rounded-xl"
                      >
                        <FaPlay /> Start Next Block
                      </button>
                    )}
                    {(isNurse || isDoctor) && !cleared && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmergencyTarget(session);
                          setEmergencyReason('');
                        }}
                        disabled={isSubmitting}
                        className="btn btn-sm btn-error btn-outline rounded-xl"
                      >
                        Emergency Renewal
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-warning mt-2">Billing does not stop therapy. A clinician must decide whether to renew or stop treatment.</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Running Sessions */}
      {activeSessions.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/70 flex items-center gap-2">
            <FaClock className="text-success" /> Active Ongoing Sessions ({activeSessions.length})
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSessions.map((session) => {
              const timeToCharge = formatCountdown(session.nextChargeAt, now);
              const cycles = Array.isArray(session.billingCycles) ? session.billingCycles : [];
              const billedAmount = cycles.reduce((sum, cycle) => sum + Number(cycle.amount || 0), 0);
              const unpaidCycles = cycles.filter((cycle) => cycle.paymentStatus === 'pending').length;
              const chargeAmount = Number(session.chargeAmount ?? session.hourlyRate ?? 0);
              const isTwentyFourHourBilling = session.billingIntervalHours === 24 && session.nextChargeAt;
              const emergencyOverrides = Array.isArray(session.emergencyOverrides) && session.emergencyOverrides.length > 0
                ? session.emergencyOverrides
                : cycles.filter((cycle) => cycle.emergencyOverride).map((cycle) => ({
                    cycleNumber: cycle.cycleNumber,
                    byName: cycle.emergencyOverrideByName,
                    reason: cycle.emergencyReason,
                  }));

              return (
                <div
                  key={session._id || session.id}
                  className="card bg-base-100 border-2 border-success/40 shadow-sm p-4 rounded-2xl relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 bg-success text-success-content px-3 py-1 rounded-bl-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                    LIVE RUNNING
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-success/10 text-success flex items-center justify-center text-lg shrink-0 mt-0.5">
                      <FaLungs />
                    </div>
                    <div className="flex-1 pr-16">
                      <h5 className="font-bold text-sm text-base-content">{session.serviceName}</h5>
                      <p className="text-xs text-base-content/70 mt-0.5">
                        <strong>Settings:</strong> {session.flowRateOrSettings || 'Continuous'}
                      </p>
                      {session.targetGoal && (
                        <p className="text-xs text-info font-medium mt-0.5">
                          <strong>Goal:</strong> {session.targetGoal}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Vitals Snapshot */}
                  {session.startVitals && (
                    <div className="mt-3 p-2.5 rounded-xl bg-base-200/60 border border-base-200 grid grid-cols-4 gap-2 text-center text-xs">
                      <div>
                        <span className="text-[10px] text-base-content/50 uppercase block font-semibold">Start SpO2</span>
                        <span className="font-bold text-base-content">{session.startVitals.spo2 || '—'}%</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-base-content/50 uppercase block font-semibold">Start BP</span>
                        <span className="font-bold text-base-content">{session.startVitals.bp || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-base-content/50 uppercase block font-semibold">Start Pulse</span>
                        <span className="font-bold text-base-content">{session.startVitals.pulse || '—'} bpm</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-base-content/50 uppercase block font-semibold">
                          {isTwentyFourHourBilling ? 'Fee / 24h' : 'Hourly rate'}
                        </span>
                        <span className="font-bold text-base-content">
                          ₦{chargeAmount.toLocaleString()}{isTwentyFourHourBilling ? '/24h' : '/hr'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Live Timer and Charge Bar */}
                  <div className="mt-4 pt-3 border-t border-base-200 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-base-content/50 block font-medium">
                        {isTwentyFourHourBilling ? 'Next 24-hour charge in:' : 'Legacy session duration:'}
                      </span>
                      <span className={`text-base font-black font-mono flex items-center gap-1.5 ${timeToCharge === 'Charge due' ? 'text-warning' : 'text-success'}`}>
                        <FaClock className="w-3.5 h-3.5" /> {isTwentyFourHourBilling ? timeToCharge : 'Uses previous hourly billing'}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-base-content/50 block font-medium">
                        {isTwentyFourHourBilling ? 'Fee per 24-hour block:' : 'Hourly rate:'}
                      </span>
                      <span className="text-sm font-bold text-base-content font-mono">
                        ₦{chargeAmount.toLocaleString()}{isTwentyFourHourBilling ? ' / 24h' : ' / hr'}
                      </span>
                    </div>
                  </div>
                  {cycles.length > 0 && (
                    <div className={`mt-2 text-xs ${unpaidCycles > 0 ? 'text-warning' : 'text-success'}`}>
                      {cycles.length} block(s) billed: ₦{billedAmount.toLocaleString()}
                      {unpaidCycles > 0 ? ` · ${unpaidCycles} pending payment` : ' · cleared'}
                    </div>
                  )}
                  {emergencyOverrides.map((override) => (
                    <p key={override.cycleNumber} className="text-[11px] text-error mt-1">
                      Emergency override · Block {override.cycleNumber} · {override.byName || 'Staff'}:
                      {' '}{override.reason || 'No reason recorded'}
                    </p>
                  ))}
                  {!emergencyOverrides.length && session.emergencyOverrideReason && (
                    <p className="text-[11px] text-error mt-1">
                      Emergency override · Block 1 · {session.emergencyOverrideByName || 'Staff'}:
                      {' '}{session.emergencyOverrideReason}
                    </p>
                  )}
                  {session.billingIntervalHours === 24 &&
                    !cycles.some((cycle) => cycle.cycleNumber === session.activeCycleNumber) && (
                      <button
                        type="button"
                        onClick={() => handleRequestBilling(session)}
                        disabled={isSubmitting}
                        className="btn btn-xs btn-warning btn-outline mt-2 rounded-lg"
                      >
                        Retry missing emergency bill
                      </button>
                    )}

                  <div className="mt-3 text-xs text-base-content/60 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <FaUserNurse className="w-3 h-3 text-primary" /> Started by: {session.startedByName}
                    </span>
                    <span>{formatNigeriaDateTimeShort(session.startedAt)}</span>
                  </div>

                  {/* Stop Action */}
                  <div className="mt-4 pt-2">
                    <button
                      onClick={() => {
                        setSessionToComplete(session);
                        setCompleteForm({
                          endVitals: {
                            bp: '',
                            pulse: session.startVitals?.pulse || '',
                            spo2: '98',
                            temperature: '',
                            respiratoryRate: '',
                          },
                          discontinuationReason: 'Patient stable, weaned off oxygen',
                          notes: '',
                        });
                      }}
                      className="btn btn-sm btn-error btn-outline w-full rounded-xl gap-2 font-semibold"
                    >
                      <FaStop className="w-3.5 h-3.5" /> Stop Therapy
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Completed Sessions Table */}
      <div className="card bg-base-100 border border-base-200 shadow-sm p-4 sm:p-5 rounded-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-base-200 mb-3">
          <h4 className="font-bold text-sm text-base-content flex items-center gap-2">
            <FaCheckCircle className="text-primary" /> Completed Therapy Sessions Log ({completedSessions.length})
          </h4>
          <span className="text-xs text-base-content/50">Cumulative billed items</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-base-content/50">Loading sessions...</div>
        ) : completedSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-base-content/50">
            No completed therapy sessions yet. Start a session when oxygen or phototherapy is administered.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-sm w-full">
              <thead>
                <tr className="text-xs text-base-content/60 border-b border-base-200">
                  <th>Therapy</th>
                  <th>Duration</th>
                  <th>Settings & Goal</th>
                  <th>Outcome / Discontinued Reason</th>
                  <th>Fee / 24 Hours</th>
                  <th>Total Billed</th>
                  <th>Administered By</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody className="text-xs divide-y divide-base-200">
                {completedSessions.map((session) => (
                  <tr key={session._id || session.id} className="hover:bg-base-200/40">
                    <td className="font-semibold text-base-content">
                      <div className="flex items-center gap-1.5">
                        <FaCheckCircle className="text-success shrink-0" />
                        {session.serviceName}
                      </div>
                      {(session.emergencyOverrides?.length
                        ? session.emergencyOverrides
                        : (session.billingCycles || []).filter((cycle) => cycle.emergencyOverride).map((cycle) => ({
                            cycleNumber: cycle.cycleNumber,
                            byName: cycle.emergencyOverrideByName,
                            reason: cycle.emergencyReason,
                          }))
                      ).map((override) => (
                        <div key={override.cycleNumber} className="text-[10px] text-error font-normal mt-1">
                          Emergency block {override.cycleNumber}: {override.byName || 'Staff'} —
                          {' '}{override.reason || 'No reason recorded'}
                        </div>
                      ))}
                    </td>
                    <td className="font-mono font-medium">
                      {session.durationHours ? `${session.durationHours} hr(s)` : `${session.durationMinutes || 0} mins`}
                    </td>
                    <td className="text-base-content/70">
                      <div>{session.flowRateOrSettings || 'Standard'}</div>
                      {session.targetGoal && <div className="text-[10px] text-info">{session.targetGoal}</div>}
                    </td>
                    <td className="text-base-content/80 max-w-[180px] truncate" title={session.discontinuationReason}>
                      {session.discontinuationReason || 'Completed'}
                      {session.endVitals?.spo2 && (
                        <span className="text-[10px] text-success block">Final SpO2: {session.endVitals.spo2}%</span>
                      )}
                    </td>
                    <td className="font-mono">
                      ₦{Number(session.chargeAmount ?? session.hourlyRate ?? 0).toLocaleString()}
                      {session.billingIntervalHours === 24 ? '/24h' : '/hr'}
                    </td>
                    <td className="font-bold text-primary font-mono">
                      ₦{Number(session.totalAmount || 0).toLocaleString()}
                    </td>
                    <td className="text-base-content/70 text-[11px]">
                      <div>{session.endedByName || session.startedByName}</div>
                    </td>
                    <td className="text-base-content/50 text-[11px]">
                      {formatNigeriaDateTimeShort(session.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: START SESSION */}
      {isStartModalOpen && (
        <div className="modal modal-open">
          <div className="modal-box max-w-lg rounded-2xl p-6">
            <h3 className="font-bold text-base sm:text-lg text-base-content flex items-center gap-2 mb-1">
              <FaPlay className="text-primary" /> Start Timed Therapy Session
            </h3>
            <p className="text-xs text-base-content/60 mb-4">
              A 24-hour service-charge bill is created first. Therapy starts after cashier payment or HMO approval, unless a clinician records an emergency override.
            </p>

            <form onSubmit={handleStartSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-base-content/70 block mb-1.5">Therapy Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {THERAPY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleServiceTypeChange(opt.value)}
                      className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${
                        startForm.serviceType === opt.value
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-base-300 text-base-content/70 hover:bg-base-200'
                      }`}
                    >
                      <opt.icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-base-content/70 block mb-1">Flow Rate / Settings</label>
                <input
                  type="text"
                  value={startForm.flowRateOrSettings}
                  onChange={(e) => setStartForm({ ...startForm, flowRateOrSettings: e.target.value })}
                  placeholder="e.g. 4 L/min via nasal cannula"
                  className="input input-sm input-bordered w-full rounded-xl text-xs"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-base-content/70 block mb-1.5">
                  Therapy Service Charge
                </label>
                <select
                  value={startForm.serviceChargeId}
                  onChange={(e) => setStartForm({ ...startForm, serviceChargeId: e.target.value })}
                  className="select select-sm select-bordered w-full rounded-xl text-xs"
                  required
                  disabled={loadingCharges}
                >
                  <option value="">
                    {loadingCharges ? 'Loading charges...' : 'Select a service charge'}
                  </option>
                  {availableTherapyCharges.map((charge) => (
                    <option key={charge.id || charge._id} value={charge.id || charge._id}>
                      {charge.service} — ₦{Number(charge.amount).toLocaleString()} / 24h
                    </option>
                  ))}
                </select>
                {availableTherapyCharges.length === 0 && !loadingCharges && (
                  <p className="text-xs text-warning mt-1">
                    No active, billable Therapy charges are configured. Ask a superadmin to add one.
                  </p>
                )}
                {selectedTherapyCharge && (
                  <p className="text-xs text-base-content/60 mt-1">
                    The selected charge covers each 24-hour therapy block.
                  </p>
                )}
              </div>

              {(isNurse || isDoctor) && (
                <div className="rounded-xl border border-error/30 bg-error/5 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-base-content">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-error checkbox-sm"
                      checked={startForm.emergencyOverride}
                      onChange={(e) => setStartForm({
                        ...startForm,
                        emergencyOverride: e.target.checked,
                        emergencyReason: e.target.checked ? startForm.emergencyReason : '',
                      })}
                    />
                    Emergency: start before payment / HMO approval
                  </label>
                  {startForm.emergencyOverride && (
                    <textarea
                      value={startForm.emergencyReason}
                      onChange={(e) => setStartForm({ ...startForm, emergencyReason: e.target.value })}
                      placeholder="Required: explain why immediate therapy is clinically necessary"
                      className="textarea textarea-sm textarea-bordered w-full rounded-xl text-xs"
                      required
                    />
                  )}
                  {startForm.emergencyOverride && (
                    <p className="text-[11px] text-error">The emergency override and reason will be recorded; the bill remains outstanding.</p>
                  )}
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-base-content/70 block mb-1">Target Clinical Goal</label>
                <input
                  type="text"
                  value={startForm.targetGoal}
                  onChange={(e) => setStartForm({ ...startForm, targetGoal: e.target.value })}
                  placeholder="Enter the patient-specific clinical goal"
                  className="input input-sm input-bordered w-full rounded-xl text-xs"
                />
              </div>

              {/* Baseline Vitals */}
              <div className="p-3 bg-base-200/50 rounded-xl border border-base-200">
                <span className="text-[11px] font-bold uppercase text-base-content/60 block mb-2">
                  Starting Patient Vitals
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-base-content/60 block">SpO2 (%)</label>
                    <input
                      type="text"
                      placeholder="e.g. 88"
                      value={startForm.startVitals.spo2}
                      onChange={(e) =>
                        setStartForm({
                          ...startForm,
                          startVitals: { ...startForm.startVitals, spo2: e.target.value },
                        })
                      }
                      className="input input-xs input-bordered w-full rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-base-content/60 block">BP</label>
                    <input
                      type="text"
                      placeholder="e.g. 120/80"
                      value={startForm.startVitals.bp}
                      onChange={(e) =>
                        setStartForm({
                          ...startForm,
                          startVitals: { ...startForm.startVitals, bp: e.target.value },
                        })
                      }
                      className="input input-xs input-bordered w-full rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-base-content/60 block">Pulse (bpm)</label>
                    <input
                      type="text"
                      placeholder="e.g. 96"
                      value={startForm.startVitals.pulse}
                      onChange={(e) =>
                        setStartForm({
                          ...startForm,
                          startVitals: { ...startForm.startVitals, pulse: e.target.value },
                        })
                      }
                      className="input input-xs input-bordered w-full rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="modal-action pt-2 border-t border-base-200">
                <button
                  type="button"
                  onClick={() => setIsStartModalOpen(false)}
                  className="btn btn-sm btn-ghost rounded-xl"
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm btn-primary rounded-xl gap-2 font-semibold"
                  disabled={
                    isSubmitting ||
                    !selectedTherapyCharge ||
                    (startForm.emergencyOverride && !startForm.emergencyReason.trim())
                  }
                >
                  <FaPlay className="w-3 h-3" /> Create Bill & Continue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {emergencyTarget && (
        <div className="modal modal-open">
          <div className="modal-box max-w-md rounded-2xl p-6">
            <h3 className="font-bold text-base text-error flex items-center gap-2 mb-2">
              <FaExclamationTriangle /> Confirm Emergency Override
            </h3>
            <p className="text-xs text-base-content/70 mb-4">
              This starts the next 24-hour block without payment or HMO approval. The bill remains outstanding, and this reason will be recorded in the session audit.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!emergencyReason.trim()) {
                  toast.error('An emergency reason is required');
                  return;
                }
                handleActivateSession(emergencyTarget, true, emergencyReason.trim());
              }}
              className="space-y-4"
            >
              <textarea
                autoFocus
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(e.target.value)}
                placeholder="Clinical reason for starting before payment"
                className="textarea textarea-bordered w-full rounded-xl text-sm"
                required
              />
              <div className="modal-action">
                <button
                  type="button"
                  onClick={() => {
                    setEmergencyTarget(null);
                    setEmergencyReason('');
                  }}
                  className="btn btn-sm btn-ghost rounded-xl"
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-sm btn-error rounded-xl" disabled={isSubmitting || !emergencyReason.trim()}>
                  Record & Start
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COMPLETE SESSION */}
      {sessionToComplete && (
        <div className="modal modal-open">
          <div className="modal-box max-w-md rounded-2xl p-6">
            <h3 className="font-bold text-base sm:text-lg text-base-content flex items-center gap-2 mb-1">
              <FaStop className="text-error" /> Stop & Finalize Session
            </h3>
            <p className="text-xs text-base-content/60 mb-4">
              Stopping ends the therapy timer. Only complete 24-hour blocks are billed; a current partial block is not charged.
            </p>

            <form onSubmit={handleCompleteSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-base-content/70 block mb-1">Discontinuation Reason</label>
                <input
                  type="text"
                  value={completeForm.discontinuationReason}
                  onChange={(e) => setCompleteForm({ ...completeForm, discontinuationReason: e.target.value })}
                  placeholder="e.g. Patient stable, weaned off oxygen"
                  className="input input-sm input-bordered w-full rounded-xl text-xs"
                  required
                />
              </div>

              <div className="p-3 bg-base-200/50 rounded-xl border border-base-200">
                <span className="text-[11px] font-bold uppercase text-base-content/60 block mb-2">
                  Ending Patient Vitals
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-base-content/60 block">Final SpO2 (%)</label>
                    <input
                      type="text"
                      placeholder="e.g. 98"
                      value={completeForm.endVitals.spo2}
                      onChange={(e) =>
                        setCompleteForm({
                          ...completeForm,
                          endVitals: { ...completeForm.endVitals, spo2: e.target.value },
                        })
                      }
                      className="input input-xs input-bordered w-full rounded-lg text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-base-content/60 block">Final Pulse</label>
                    <input
                      type="text"
                      placeholder="e.g. 78"
                      value={completeForm.endVitals.pulse}
                      onChange={(e) =>
                        setCompleteForm({
                          ...completeForm,
                          endVitals: { ...completeForm.endVitals, pulse: e.target.value },
                        })
                      }
                      className="input input-xs input-bordered w-full rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-base-content/60 block">Final BP</label>
                    <input
                      type="text"
                      placeholder="e.g. 120/80"
                      value={completeForm.endVitals.bp}
                      onChange={(e) =>
                        setCompleteForm({
                          ...completeForm,
                          endVitals: { ...completeForm.endVitals, bp: e.target.value },
                        })
                      }
                      className="input input-xs input-bordered w-full rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-base-content/70 block mb-1">Closing Nurse Notes</label>
                <textarea
                  rows={2}
                  value={completeForm.notes}
                  onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                  placeholder="Optional observations or patient tolerance..."
                  className="textarea textarea-bordered w-full rounded-xl text-xs"
                />
              </div>

              <div className="modal-action pt-2 border-t border-base-200">
                <button
                  type="button"
                  onClick={() => setSessionToComplete(null)}
                  className="btn btn-sm btn-ghost rounded-xl"
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm btn-error text-white rounded-xl gap-2 font-semibold"
                  disabled={isSubmitting}
                >
                  <FaStop className="w-3 h-3" /> Stop & Bill Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TimedTherapyTab;

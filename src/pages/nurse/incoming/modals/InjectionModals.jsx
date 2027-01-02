import { todayText } from '@/utils/serverClock';
import React, { useState, useEffect, useCallback } from "react";
import { FaUser } from "react-icons/fa6";
import { FaRegIdBadge } from "react-icons/fa6";
import apiClient from "@/services/api/apiClient";
import toast from "react-hot-toast";
import { updatePrescription } from "@/services/api/prescriptionsAPI";
import { createAppointment, getAllAppointments } from "@/services/api/appointmentsAPI";
import KolakLoader from "@/components/common/KolakLoader";

// ─── Helper ───────────────────────────────────────────────────────────────────
const checkAllCompleted = (medications = []) =>
  medications.some((med) => ['injection', 'subcutaneous'].includes(med.medicationType)) &&
  medications
    .filter((med) => ['injection', 'subcutaneous'].includes(med.medicationType))
    .every((med) => med.injectionStatus === "completed");

// Parse "8hly", "12hly", "od", "bd", "tds", "qds" into hours-between-doses
const parseIntervalHours = (frequency) => {
  if (!frequency) return null;
  const str = String(frequency).toLowerCase().replace(/\s+/g, "");
  const hlyMatch = str.match(/^(\d+)hly$/);
  if (hlyMatch) return Number(hlyMatch[1]);
  const shorthand = { od: 24, bd: 12, tds: 8, qds: 6 };
  return shorthand[str] ?? null;
};

// Parse "5/7" duration into total course days (numerator = days)
const parseDurationDays = (duration) => {
  if (!duration) return null;
  const str = String(duration).trim();
  const slashMatch = str.match(/^(\d+)\s*\/\s*\d+$/);
  if (slashMatch) return Number(slashMatch[1]);
  const numMatch = str.match(/^(\d+)/);
  return numMatch ? Number(numMatch[1]) : null;
};

// Total doses for the full course, or null if we can't parse it
const getTotalDoses = (med) => {
  const days = parseDurationDays(med?.duration);
  const intervalHours = parseIntervalHours(med?.frequency);
  if (!days || !intervalHours) return null;
  return Math.round((days * 24) / intervalHours);
};

// ─── Sub-components ───────────────────────────────────────────────────────────
const LoadingScreen = () => (
  <div className="fixed inset-0 z-50 p-3 bg-black/20 backdrop-blur-xs flex justify-center items-center">
    <div className="bg-base-100 shadow-xl p-8 rounded-2xl flex flex-col items-center gap-3">
      <KolakLoader />
      <p className="text-center text-sm font-medium text-base-content/70">Loading prescription...</p>
    </div>
  </div>
);

const EmptyScreen = ({ onClose }) => (
  <div className="fixed inset-0 z-50 p-3 bg-black/10 backdrop-blur-[1px] bg-opacity-40 flex justify-center items-center" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
    <div className="bg-white shadow-lg p-6 rounded-lg">
      <p className="text-center mb-4">No data found</p>
      <button onClick={onClose} className="btn btn-primary w-full">
        Close
      </button>
    </div>
  </div>
);

const MedicationRow = ({ med, index, onDosesChange, onStatusChange, isCompleted }) => {
  const totalDoses = getTotalDoses(med);
  const dosesGiven = Number(med.dosesGiven) || 0;
  const remaining = totalDoses !== null ? Math.max(totalDoses - dosesGiven, 0) : null;

  return (
    <div className="w-full space-y-4">
      <div className="flex items-start gap-8 flex-wrap">
        <div>
          <div className="text-[12px] text-gray-600">Drug Code</div>
          <div className="flex items-center gap-2 mt-1">
            <FaRegIdBadge />
            <p className="text-[14px] font-medium">{med.drugCode}</p>
          </div>
        </div>

        <div>
          <div className="text-[12px] text-gray-600">Drug Name</div>
          <p className="text-[14px] font-medium mt-1">{med.drugName}</p>
        </div>

        <div>
          <div className="text-[12px] text-gray-600">Dosage</div>
          <div className="flex items-center gap-2 mt-1">
            <FaRegIdBadge />
            <p className="text-[14px] font-medium">{med.dosage}</p>
          </div>
        </div>

        <div>
          <div className="text-[12px] text-gray-600">Duration</div>
          <p className="text-[14px] font-medium mt-1">{med.duration}</p>
        </div>

        <div>
          <div className="text-[12px] text-gray-600">Frequency</div>
          <div className="flex items-center gap-2 mt-1">
            <FaRegIdBadge />
            <p className="text-[14px] font-medium">{med.frequency}</p>
          </div>
        </div>

        <div>
          <label className="block mb-2 text-sm font-medium text-base-content/70">
            Doses Given
          </label>
          <input
            type="number"
            value={med.dosesGiven ?? 0}
            min={0}
            disabled={isCompleted}
            onChange={(e) => onDosesChange(index, Number(e.target.value))}
            className="input input-bordered input-sm w-20"
          />
        </div>

        <div>
          <div className="text-[12px] text-gray-600">Instruction</div>
          <p className="text-[14px] font-medium mt-1">{med.instructions}</p>
        </div>
      </div>

      <div className="bg-[#F0EEF3] p-4 w-full rounded">
        <label className="flex items-center gap-2 mb-3">
          <FaUser color="#00943C" />
          <h5 className="font-[500]">Injection Status:</h5>
        </label>
        {isCompleted ? (
          <span className="badge badge-success badge-outline">
            {med.injectionStatus === "completed" ? "Completed" : "Skipped"}
          </span>
        ) : (
          <select
            value={med.injectionStatus || ""}
            onChange={(e) => onStatusChange(index, e.target.value)}
            className="select select-bordered select-sm"
          >
            <option value="">Select status</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="skipped">Skipped</option>
          </select>
        )}

        {totalDoses !== null && (
          <p className="text-xs text-gray-600 mt-2">
            {remaining} of {totalDoses} dose(s) remaining
          </p>
        )}

      </div>
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
const InjectionModals = ({ isOpen, setIsRecordInjection, patientId, dependantId, patientData }) => {
  const [prescription, setPrescription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updateLoading, setUpdateLoading] = useState(false);
  const [isFullyAdministered, setIsFullyAdministered] = useState(false);
  const [scheduledAppointments, setScheduledAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(false);
  const [scheduleCheckError, setScheduleCheckError] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [nextTime, setNextTime] = useState("");
  const [isScheduling, setIsScheduling] = useState(false);

  // ─── Fetch ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    const fetchPrescription = async () => {
      try {
        setLoading(true);
        const res = await apiClient.get(
          `/prescription/getPrescriptionByPatientId/${patientId}`
        );

        if (cancelled) return;

        const data = res.data.data;
        const list = Array.isArray(data) ? data : (data ? [data] : []);

        const scoped = dependantId
          ? list.filter((p) => String(p?.dependantId) === String(dependantId))
          : list.filter((p) => !p?.dependantId);

        const sortedScoped = [...scoped].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        let prescriptionData = sortedScoped.find(p => {
          const injectionMeds = (p.medications || []).filter(
            m => ['injection', 'subcutaneous'].includes(m.medicationType)
          );
          if (!injectionMeds.length) return false;
          return injectionMeds.some(m => m.injectionStatus !== "completed");
        }) || sortedScoped.find(p => {
          const injectionMeds = (p.medications || []).filter(
            m => ['injection', 'subcutaneous'].includes(m.medicationType)
          );
          return injectionMeds.length > 0;
        }) || null;

        setPrescription(prescriptionData);
        setIsFullyAdministered(
          checkAllCompleted(prescriptionData?.medications || [])
        );

      } catch (err) {
        if (!cancelled) {
          console.error("Error fetching prescription:", err);
          toast.error("Unable to load injection records");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const fetchScheduledAppointments = async () => {
      try {
        setAppointmentsLoading(true);
        setScheduleCheckError("");
        const query = {
          patientId,
          appointmentType: "injection_followup",
          status: "scheduled,in_progress",
        };
        if (dependantId) query.dependantId = dependantId;
        const res = await getAllAppointments(query);
        if (cancelled) return;

        const data = res?.data?.data ?? res?.data ?? [];
        const list = Array.isArray(data) ? data : (data?.appointments ?? []);
        const scopedAppointments = list.filter((appointment) =>
          String(appointment?.patientId || appointment?.patient?.id || "") === String(patientId) &&
          String(appointment?.dependantId || appointment?.dependant?.id || "") === String(dependantId || "")
        );
        setScheduledAppointments(scopedAppointments);
      } catch (err) {
        if (!cancelled) {
          console.error("Error fetching injection follow-up appointments:", err);
          setScheduleCheckError("Could not check for an existing follow-up appointment.");
        }
      } finally {
        if (!cancelled) setAppointmentsLoading(false);
      }
    };

    fetchPrescription();
    fetchScheduledAppointments();
    return () => { cancelled = true; };
  }, [isOpen, patientId, dependantId]);

    const patientName =
    patientData?.fullName ||
    `${patientData?.firstName || ""} ${patientData?.lastName || ""}`.trim() ||
    "Unknown Patient";

    const injectionMeds = (prescription?.medications || [])
      .map((med, originalIndex) => ({ ...med, originalIndex }))
      .filter((med) => ['injection', 'subcutaneous'].includes(med.medicationType));
    const completedInjections = injectionMeds.filter((med) => med.injectionStatus === "completed");
    const activeInjections = injectionMeds.filter((med) => med.injectionStatus !== "completed");
    const schedulableInjections = activeInjections.filter((med) => {
      const totalDoses = getTotalDoses(med);
      const remaining = totalDoses === null
        ? null
        : Math.max(totalDoses - (Number(med.dosesGiven) || 0), 0);
      return med.injectionStatus !== "skipped" && (remaining === null || remaining > 0);
    });

  // ─── Medication field handlers ───────────────────────────────────────────────
  const updateMedicationField = useCallback((index, field, value) => {
    setPrescription((prev) => {
      const updated = [...prev.medications];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, medications: updated };
    });
  }, []);

  const handleDosesChange = useCallback((index, value) => {
    updateMedicationField(index, "dosesGiven", value);
  }, [updateMedicationField]);

  const handleStatusChange = useCallback((index, value) => {
    updateMedicationField(index, "injectionStatus", value);
  }, [updateMedicationField]);

  const handleScheduleNextDose = async () => {
    if (!nextDate || !nextTime) {
      toast.error("Please pick a date and time for the next dose");
      return;
    }
    if (isScheduling) {
      return;
    }

    const followUpMedications = injectionMeds.filter((med) => {
      const totalDoses = getTotalDoses(med);
      const dosesGiven = Number(med.dosesGiven) || 0;
      const remaining = totalDoses === null ? null : Math.max(totalDoses - dosesGiven, 0);
      return !["completed", "skipped"].includes(med.injectionStatus) &&
        (remaining === null || remaining > 0);
    });
    if (!followUpMedications.length) {
      toast.error("There are no remaining injections to schedule");
      return;
    }

    try {
      setIsScheduling(true);
      const payload = {
        patientId,
        dependantId: dependantId || undefined,
        appointmentDate: nextDate,
        appointmentTime: `${nextTime}:00`,
        department: "nurse",
        appointmentType: "injection_followup",
        procedureName: "Injection follow-up",
        notes: followUpMedications.map((med) => {
          const totalDoses = getTotalDoses(med);
          const nextDoseNumber = (Number(med.dosesGiven) || 0) + 1;
          return `${med.drugName}: dose ${nextDoseNumber}${totalDoses ? `/${totalDoses}` : ""}`;
        }).join("; "),
        status: "scheduled",
      };

      const res = await toast.promise(createAppointment(payload), {
        loading: "Scheduling next dose...",
        success: "Injection follow-up scheduled",
        error: (e) => e?.response?.data?.error || e?.message || "Failed to schedule appointment",
      });

      const created = res?.data?.data ?? res?.data ?? res;
      setScheduledAppointments((previous) => [created, ...previous]);
      setNextDate("");
      setNextTime("");
    } catch (err) {
      console.error("Schedule next dose failed:", err);
    } finally {
      setIsScheduling(false);
    }
  };

  // ─── Update ──────────────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    try {
      setUpdateLoading(true);

      const payload = {
        medications: prescription.medications.map((med) => ({
          ...med,
          dosesGiven: med.dosesGiven,
          injectionStatus: med.injectionStatus || "pending",
        })),
      };

      const res = await toast.promise(
        updatePrescription(prescription._id, payload),
        {
          loading: "Updating prescription...",
          success: "Prescription updated successfully",
          error: "Failed to update prescription",
        }
      );

      const updated = res?.data?.data ?? res?.data ?? { ...prescription, ...payload };
      setPrescription(updated);
      setIsFullyAdministered(checkAllCompleted(updated.medications));
    } catch (err) {
      console.error("Update failed:", err);
    } finally {
      setUpdateLoading(false);
    }
  };

  // ─── Guards ──────────────────────────────────────────────────────────────────
  if (loading) return <LoadingScreen />;
  if (!prescription) return <EmptyScreen onClose={() => setIsRecordInjection(false)} />;
  if (!isOpen) return null;

  // ─── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 p-3 bg-black/10 backdrop-blur-sm bg-opacity-40 flex justify-center items-start overflow-y-auto" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      <div className="bg-[#FFFFFF] shadow-lg p-6 max-w-[600px] w-full mt-10 rounded-lg">
        <div className="w-full">
          {/* Header */}
          <h5 className="text-[#00943C] text-[24px] font-[600]">
            Injection Details
          </h5>

          {/* Patient Info */}
          <div className="bg-[#F0EEF3] p-4 w-full rounded mt-10">
            <div className="flex items-center gap-2 mb-3">
              <FaUser color="#00943C" />
              <h5 className="font-[500]">Patient Information</h5>
            </div>
            <div className="flex justify-between flex-wrap gap-4">
              <div>
              
                <div>
                  <div className="text-[12px] text-gray-600">Patient Name</div>
                  <p className="text-[14px] font-medium mt-1">{patientName}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Medications */}
          <div className="bg-[#F0EEF3] p-4 w-full rounded">
            <div className="flex items-center gap-2 mb-3">
              <FaRegIdBadge color="#00943C" />
              <h5 className="font-[500]">Injection Record</h5>
            </div>
            {activeInjections.length > 0 && (
              <>
                <h5 className="font-[500] mt-3 mb-2">Injection records</h5>
                <div className="space-y-5">
                  {activeInjections.map((med) => (
                    <MedicationRow
                  key={`${prescription._id}-${med.originalIndex}`}
                      med={med}
                      index={med.originalIndex}
                      onDosesChange={handleDosesChange}
                      onStatusChange={handleStatusChange}
                    />
                  ))}
                </div>
              </>
            )}

            {schedulableInjections.length > 0 && (
              <div className="mt-5 rounded-lg border border-base-300 bg-base-100 p-4">
                <h5 className="font-[500]">Next dose appointment</h5>
                {appointmentsLoading && (
                  <p className="mt-2 text-xs text-base-content/60">Checking existing appointments...</p>
                )}
                {scheduleCheckError && (
                  <p className="mt-2 text-xs text-warning">{scheduleCheckError}</p>
                )}
                {scheduledAppointments.length > 0 && (
                  <div className="mt-2 text-xs text-success">
                    <p>
                      {scheduledAppointments.length === 1
                        ? "A follow-up is already scheduled; you can schedule another dose below."
                        : `${scheduledAppointments.length} follow-ups are already scheduled; you can schedule another dose below.`}
                    </p>
                    {scheduledAppointments.slice(0, 3).map((appointment) => (
                      <p key={appointment.id || appointment._id}>
                        {appointment.appointmentDate} at {String(appointment.appointmentTime || "").slice(0, 5)}
                      </p>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-xs text-base-content/60">
                  One appointment will cover {schedulableInjections.length} remaining injection{schedulableInjections.length === 1 ? "" : "s"}.
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label className="form-control">
                    <span className="label-text mb-1 text-xs">Date</span>
                    <input
                      type="date"
                      value={nextDate}
                      min={todayText()}
                      onChange={(e) => setNextDate(e.target.value)}
                      className="input input-bordered input-sm"
                    />
                  </label>
                  <label className="form-control">
                    <span className="label-text mb-1 text-xs">Time</span>
                    <input
                      type="time"
                      value={nextTime}
                      onChange={(e) => setNextTime(e.target.value)}
                      className="input input-bordered input-sm"
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={!nextDate || !nextTime || isScheduling}
                    onClick={handleScheduleNextDose}
                  >
                    {isScheduling ? "Scheduling..." : "Schedule Next Dose"}
                  </button>
                </div>
              </div>
            )}

            {completedInjections.length > 0 && (
              <section className="mt-5 rounded-lg border border-success/30 bg-success/5 p-4">
                <h5 className="font-[500] text-success">
                  Completed injections ({completedInjections.length})
                </h5>
                <div className="mt-3 space-y-5">
                  {completedInjections.map((med) => (
                    <MedicationRow
                      key={`${prescription._id}-completed-${med.originalIndex}`}
                      med={med}
                      index={med.originalIndex}
                      isCompleted
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Buttons */}
        <div className="mx-auto justify-center items-center flex flex-wrap gap-[16px] mt-3">
          <button
            onClick={() => setIsRecordInjection(false)}
            className="min-w-[100px] h-[52px] rounded-[6px] border-[1px] border-[#AEAAAE] px-[24px] py-[16px] text-[#111215] text-[16px] font-[600] flex justify-center items-center cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={handleUpdate}
            disabled={updateLoading || isFullyAdministered}
            className="bg-[#00943C] min-w-[207px] h-[52px] px-[24px] py-[16px] rounded-[6px] text-[#FAFAFA] text-[16px] font-[600] flex justify-center items-center cursor-pointer disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {updateLoading ? "Saving..." : isFullyAdministered ? "All Injections Completed" : "Save Injection Record"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InjectionModals;
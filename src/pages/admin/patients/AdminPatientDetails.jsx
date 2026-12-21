import React, { useState, useEffect, useMemo } from "react";
import { useParams, useLocation } from "react-router-dom";
import AdminLayout from "@/layouts/admin/AdminLayout";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { fetchPatientById } from "@/store/slices/patientsSlice";
import PatientDetailsCard from "@/components/common/PatientDetailsCard";
import GeneralInfoCard from "@/components/frontdesk/patients/GeneralInfoCard";
import AdditionalInfoCard from "@/components/frontdesk/patients/AdditionalInfoCard";
import HmoDependantsSection from "@/components/frontdesk/patients/HmoDependantsSection";
import PatientBillsHistory from "@/components/frontdesk/patients/PatientBillsHistory";
import CurrentVitalsCard from "@/components/doctor/patient/CurrentVitalsCard";
import KolakLoader from "@/components/common/KolakLoader";
import {
  ConsultationDetailModal,
  AntenatalDetailModal,
  AppointmentDetailsModal,
  LabResultDetailsModal,
} from "@/components/modals";
import { getConsultations } from "@/services/api/consultationAPI";
import { getAnteNatalRecordByPatientId, unwrapAnteNatalRecords } from "@/services/api/anteNatalAPI";
import { getPrescriptionByPatientId } from "@/services/api/prescriptionsAPI";
import { getAllAppointments } from "@/services/api/appointmentsAPI";
import { getLabResults } from "@/services/api/labResultsAPI";
import { getVitalsByPatient, getLatestVital, normalizeVitalsResponse } from "@/services/api/vitalsAPI";
import { getDependantById } from "@/services/api/dependantAPI";
import { formatNigeriaDate, formatNigeriaDateTime } from "@/utils/formatDateTimeUtils";
import { FaStethoscope, FaCalendarAlt, FaVial } from "react-icons/fa";
import { MdPregnantWoman } from "react-icons/md";

import { isMaleGender } from '@/utils/gender';
const AdminPatientDetails = () => {
  const { patientId } = useParams();
  const location = useLocation();
  const dispatch = useAppDispatch();

  const { currentPatient, isLoading } = useAppSelector((state) => state.patients);
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const dependantId = location?.state?.dependantId || searchParams.get("dependantId") || null;
  const dependantSnapshot = location?.state?.dependantSnapshot || null;
  const isViewingDependant = Boolean(dependantId);

  const [subject, setSubject] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [consultations, setConsultations] = useState([]);
  const [consultationsLoading, setConsultationsLoading] = useState(true);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const [prescriptionsByConsultation, setPrescriptionsByConsultation] = useState({});
  const [antenatalRecords, setAntenatalRecords] = useState([]);
  const [antenatalLoading, setAntenatalLoading] = useState(true);
  const [selectedAntenatal, setSelectedAntenatal] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [latestVital, setLatestVital] = useState(null);
  const [vitalsLoading, setVitalsLoading] = useState(true);
  const [labResults, setLabResults] = useState([]);
  const [labLoading, setLabLoading] = useState(true);
  const [selectedLabResult, setSelectedLabResult] = useState(null);

  const patient = currentPatient || location?.state?.patientSnapshot || null;

  useEffect(() => {
    if (patientId) {
      dispatch(fetchPatientById(patientId));
    }
  }, [dispatch, patientId]);

  useEffect(() => {
    let mounted = true;
    const loadSubject = async () => {
      setSubjectLoading(true);
      if (isViewingDependant && dependantId) {
        try {
          const res = await getDependantById(dependantId);
          const dep =
            res?.data?.data?.dependant ||
            res?.data?.dependant ||
            res?.data?.data ||
            res?.data;
          if (mounted) setSubject(dep || dependantSnapshot);
        } catch {
          if (mounted) {
            const fromPatient = (patient?.dependants || []).find(
              (item) => String(item.id || item._id) === String(dependantId)
            );
            setSubject(fromPatient || dependantSnapshot || null);
          }
        }
      } else {
        if (mounted) setSubject(patient);
      }
      if (mounted) setSubjectLoading(false);
    };
    loadSubject();
    return () => {
      mounted = false;
    };
  }, [isViewingDependant, dependantId, dependantSnapshot, patient]);

  useEffect(() => {
    let mounted = true;
    const loadClinicalData = async () => {
      if (!patientId) return;
      setConsultationsLoading(true);
      setAntenatalLoading(true);
      setAppointmentsLoading(true);
      setVitalsLoading(true);
      setLabLoading(true);

      const [consRes, apptRes, vitRes, ancRes, rxRes, labRes] = await Promise.allSettled([
        getConsultations({ patientId }),
        getAllAppointments({ patientId }),
        getVitalsByPatient(patientId),
        getAnteNatalRecordByPatientId(patientId),
        getPrescriptionByPatientId(patientId),
        getLabResults({ patientId }),
      ]);

      if (!mounted) return;

      const scopeFilter = (items) =>
        (Array.isArray(items) ? items : []).filter((item) =>
          isViewingDependant ? item?.dependantId === dependantId : !item?.dependantId
        );

      if (consRes.status === "fulfilled") {
        const raw = consRes.value?.data?.data ?? consRes.value?.data ?? consRes.value ?? [];
        const list = Array.isArray(raw) ? raw : raw?.consultations ?? [];
        setConsultations(
          scopeFilter(list).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        );
      } else {
        setConsultations([]);
      }
      setConsultationsLoading(false);

      if (rxRes.status === "fulfilled") {
        const raw = rxRes.value?.data?.data ?? rxRes.value?.data ?? rxRes.value ?? [];
        const list = Array.isArray(raw) ? raw : [];
        const grouped = {};
        list.forEach((rx) => {
          const cid = rx.consultationId;
          if (cid) {
            if (!grouped[cid]) grouped[cid] = [];
            grouped[cid].push(rx);
          }
        });
        setPrescriptionsByConsultation(grouped);
      }

      if (apptRes.status === "fulfilled") {
        const raw = apptRes.value?.data?.data ?? apptRes.value?.data ?? apptRes.value ?? [];
        const list = Array.isArray(raw) ? raw : raw?.appointments ?? [];
        setAppointments(
          scopeFilter(list).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        );
      } else {
        setAppointments([]);
      }
      setAppointmentsLoading(false);

      if (vitRes.status === "fulfilled") {
        const normalized = normalizeVitalsResponse(vitRes.value);
        const scoped = scopeFilter(normalized);
        setLatestVital(getLatestVital(scoped));
      } else {
        setLatestVital(null);
      }
      setVitalsLoading(false);

      if (ancRes.status === "fulfilled") {
        const list = unwrapAnteNatalRecords(ancRes.value);
        setAntenatalRecords(
          scopeFilter(list).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        );
      } else {
        setAntenatalRecords([]);
      }
      setAntenatalLoading(false);

      if (labRes.status === "fulfilled") {
        const raw = labRes.value?.data?.data ?? labRes.value?.data ?? labRes.value ?? [];
        const list = Array.isArray(raw) ? raw : [];
        setLabResults(
          scopeFilter(list).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        );
      } else {
        setLabResults([]);
      }
      setLabLoading(false);
    };

    loadClinicalData();
    return () => {
      mounted = false;
    };
  }, [patientId, isViewingDependant, dependantId]);

  const activeProfile = subject || patient;
  const displayPatient = useMemo(() => {
    if (!isViewingDependant) return patient;

    const guardian = patient || {};
    const dependant = subject || dependantSnapshot || {};

    return {
      ...guardian,
      id: dependant.id || dependantId,
      firstName: dependant.firstName,
      lastName: dependant.lastName,
      middleName: dependant.middleName,
      dob: dependant.dob || dependant.dateOfBirth || dependant.birthDate,
      gender: dependant.gender,
      status: dependant.status || dependantSnapshot?.status,
      statusSenderName: dependant.statusSenderName || dependantSnapshot?.statusSenderName,
      statusUser: dependant.statusUser || dependantSnapshot?.statusUser,
      updatedAt: dependant.updatedAt || dependantSnapshot?.updatedAt,
      relationshipType: dependant.relationshipType || dependantSnapshot?.relationshipType,
      individualCardType: dependant.cardType || null,
      cardType: dependant.cardType || guardian.cardType,
      cardTypes: dependant.cardTypes || (dependant.cardType ? [dependant.cardType] : guardian.cardTypes),
      hospitalId: guardian.hospitalId,
      hmos: Array.isArray(guardian.hmos)
        ? guardian.hmos.filter((hmo) => hmo.dependantId === (dependant.id || dependantId))
        : [],
      dependants: [],
    };
  }, [isViewingDependant, patient, subject, dependantSnapshot, dependantId]);

  const summarySubject = useMemo(() => {
    if (!isViewingDependant) {
      const guardian = patient || {};
      return {
        ...guardian,
        fullName: `${guardian.firstName || ""} ${guardian.lastName || ""}`.trim() || guardian.name || "Unknown",
        phone: guardian.phone || guardian.phoneNumber,
        hmos: Array.isArray(guardian.hmos)
          ? guardian.hmos.filter((hmo) => !hmo.dependantId)
          : [],
      };
    }

    const dependant = subject || dependantSnapshot || {};
    const guardian = patient || {};
    return {
      ...dependant,
      id: dependant.id || dependantId,
      fullName: `${dependant.firstName || ""} ${dependant.lastName || ""}`.trim() || "Dependant",
      phone: dependant.phone || guardian.phone || guardian.phoneNumber,
      hospitalId: guardian.hospitalId,
      hmos: Array.isArray(guardian.hmos)
        ? guardian.hmos.filter((hmo) => hmo.dependantId === (dependant.id || dependantId))
        : [],
    };
  }, [isViewingDependant, subject, dependantSnapshot, patient, dependantId]);

  return (
    <AdminLayout>
      {(isLoading || subjectLoading) && !activeProfile && (
        <KolakLoader fullscreen text="Loading patient details..." />
      )}

      <div className="space-y-6">
        {/* Patient Details Card (same clean layout as Frontdesk) */}
        {activeProfile && (
          <PatientDetailsCard
            patient={displayPatient}
            summarySubject={summarySubject}
            isViewingDependant={isViewingDependant}
          />
        )}

        {/* Current Vitals */}
        <CurrentVitalsCard
          patient={summarySubject}
          latest={latestVital}
          loading={vitalsLoading}
          buttonHidden
        />

        {/* General and Additional Information */}
        {displayPatient && (
          <>
            <GeneralInfoCard patient={displayPatient} />
            <AdditionalInfoCard patient={displayPatient} />
          </>
        )}

        {/* HMO & Dependants */}
        {patient && (
          <HmoDependantsSection
            patient={patient}
            readOnly
            viewingDependantId={isViewingDependant ? dependantId : null}
            baseRoute="/dashboard/admin/patients"
          />
        )}

        {/* Consultations */}
        <div className="bg-base-100 rounded-2xl border border-base-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-base-content flex items-center gap-2">
              <FaStethoscope className="text-primary" />
              Consultations ({consultations.length})
            </h2>
          </div>

          {consultationsLoading ? (
            <div className="py-6 text-center text-sm text-base-content/60">Loading consultations...</div>
          ) : consultations.length === 0 ? (
            <div className="py-6 text-center text-sm text-base-content/50">
              No consultations recorded for this patient.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm w-full">
                <thead>
                  <tr className="text-xs uppercase text-base-content/60">
                    <th>Date</th>
                    <th>Doctor</th>
                    <th>Complaint / Diagnosis</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {consultations.map((c) => (
                    <tr key={c.id} className="hover">
                      <td className="text-xs">{formatNigeriaDateTime(c.createdAt)}</td>
                      <td className="text-xs font-semibold">
                        {c.doctor ? `Dr. ${c.doctor.firstName} ${c.doctor.lastName}` : "Doctor"}
                      </td>
                      <td className="text-xs max-w-xs truncate">
                        {c.diagnosis || c.presentingComplaint || c.chiefComplaint || "—"}
                      </td>
                      <td>
                        <span className="badge badge-outline badge-xs capitalize">
                          {c.status || "completed"}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedConsultation(c)}
                          className="btn btn-xs btn-ghost text-primary"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Antenatal records are for women only: hidden for male patients and dependants */}
        {/* Antenatal Records */}
        {!isMaleGender(summarySubject?.gender) && (
          <div className="bg-base-100 rounded-2xl border border-base-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-base-content flex items-center gap-2">
                <MdPregnantWoman className="text-primary w-5 h-5" />
                Antenatal Records ({antenatalRecords.length})
              </h2>
            </div>

            {antenatalLoading ? (
              <div className="py-6 text-center text-sm text-base-content/60">Loading antenatal records...</div>
            ) : antenatalRecords.length === 0 ? (
              <div className="py-6 text-center text-sm text-base-content/50">
                No antenatal records found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-sm w-full">
                  <thead>
                    <tr className="text-xs uppercase text-base-content/60">
                      <th>Date</th>
                      <th>Gestational Age</th>
                      <th>EDD</th>
                      <th>Notes</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {antenatalRecords.map((anc) => (
                      <tr key={anc.id || anc._id} className="hover">
                        <td className="text-xs">{formatNigeriaDate(anc.createdAt)}</td>
                        <td className="text-xs">{anc.gestationalAge || "—"}</td>
                        <td className="text-xs">{anc.edd ? formatNigeriaDate(anc.edd) : "—"}</td>
                        <td className="text-xs max-w-xs truncate">{anc.notes || anc.remarks || "—"}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedAntenatal(anc)}
                            className="btn btn-xs btn-ghost text-primary"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Appointments */}
        <div className="bg-base-100 rounded-2xl border border-base-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-base-content flex items-center gap-2">
              <FaCalendarAlt className="text-primary" />
              Appointments ({appointments.length})
            </h2>
          </div>

          {appointmentsLoading ? (
            <div className="py-6 text-center text-sm text-base-content/60">Loading appointments...</div>
          ) : appointments.length === 0 ? (
            <div className="py-6 text-center text-sm text-base-content/50">
              No appointments recorded.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm w-full">
                <thead>
                  <tr className="text-xs uppercase text-base-content/60">
                    <th>Date & Time</th>
                    <th>Department / Type</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((appt) => (
                    <tr key={appt.id} className="hover">
                      <td className="text-xs">
                        {formatNigeriaDateTime(appt.appointmentDate || appt.createdAt)}
                      </td>
                      <td className="text-xs capitalize">{appt.department || appt.type || "General"}</td>
                      <td>
                        <span className="badge badge-outline badge-xs capitalize">
                          {appt.status || "scheduled"}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAppointmentId(appt.id);
                            setIsAppointmentModalOpen(true);
                          }}
                          className="btn btn-xs btn-ghost text-primary"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Diagnostics & Lab Results */}
        <div className="bg-base-100 rounded-2xl border border-base-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-base-content flex items-center gap-2">
              <FaVial className="text-primary" />
              Diagnostics & Lab Results ({labResults.length})
            </h2>
          </div>

          {labLoading ? (
            <div className="py-6 text-center text-sm text-base-content/60">Loading lab & scan results...</div>
          ) : labResults.length === 0 ? (
            <div className="py-6 text-center text-sm text-base-content/50">
              No diagnostic or lab results recorded for this patient.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm w-full">
                <thead>
                  <tr className="text-xs uppercase text-base-content/60">
                    <th>Date</th>
                    <th>Test / Scan Name</th>
                    <th>Clinician</th>
                    <th>Flag</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {labResults.map((res) => {
                    const first = Array.isArray(res.result) ? res.result[0] : null;
                    const flag = first?.flag || res.flag || "—";
                    const attachedFiles = Array.isArray(res.attachedFiles)
                      ? res.attachedFiles
                      : Array.isArray(res.form?.attachments)
                        ? res.form.attachments
                        : [];
                    const hasScanFile = attachedFiles.some((file) =>
                      /image\/|scan|ultrasound|sonograph/i.test(
                        `${file?.mimetype || ""} ${file?.name || ""} ${file?.filename || ""}`
                      )
                    );
                    const resultName =
                      res.investigationName ||
                      res.testName ||
                      res.form?.testName ||
                      res.form?.investigationName ||
                      res.form?.testType ||
                      (Array.isArray(res.result)
                        ? res.result.map((item) => item.code || item.name).filter(Boolean).join(", ")
                        : "") ||
                      (res.sonographerName || hasScanFile
                        ? "Sonography Scan"
                        : "Laboratory Result");
                    const clinician =
                      res.sonographerName ||
                      res.form?.sonographerName ||
                      res.scientistName ||
                      res.labTechnicianName ||
                      res.technician?.fullName ||
                      [res.technician?.firstName, res.technician?.lastName].filter(Boolean).join(" ") ||
                      res.form?.labTechnicianName ||
                      "Lab / Sonography";
                    const isAbnormal = ["C", "H", "HIGH", "LOW", "ABNORMAL", "CRITICAL", "POSITIVE"]
                      .includes(String(flag).toUpperCase());
                    return (
                      <tr key={res.id || res._id} className="hover">
                        <td className="text-xs">{formatNigeriaDateTime(res.createdAt)}</td>
                        <td className="text-xs font-semibold">
                          {resultName}
                        </td>
                        <td className="text-xs">
                          {clinician}
                        </td>
                        <td>
                          <span
                            className={`badge badge-xs font-bold ${
                              isAbnormal ? "badge-error text-white" : flag === "—" ? "badge-ghost" : "badge-success text-white"
                            }`}
                          >
                            {flag}
                          </span>
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedLabResult(res)}
                            className="btn btn-xs btn-ghost text-primary"
                          >
                            View Result
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Patient Bills History */}
        <PatientBillsHistory
          patientId={patientId}
          dependantId={isViewingDependant ? dependantId : null}
        />
      </div>

      {/* Modals */}
      <LabResultDetailsModal
        isOpen={Boolean(selectedLabResult)}
        onClose={() => setSelectedLabResult(null)}
        labResult={selectedLabResult}
      />

      {selectedConsultation && (
        <ConsultationDetailModal
          consultation={selectedConsultation}
          prescriptions={prescriptionsByConsultation[selectedConsultation.id] || []}
          onClose={() => setSelectedConsultation(null)}
        />
      )}

      {selectedAntenatal && (
        <AntenatalDetailModal
          record={selectedAntenatal}
          onClose={() => setSelectedAntenatal(null)}
        />
      )}

      {isAppointmentModalOpen && selectedAppointmentId && (
        <AppointmentDetailsModal
          isOpen={isAppointmentModalOpen}
          appointmentId={selectedAppointmentId}
          onClose={() => {
            setIsAppointmentModalOpen(false);
            setSelectedAppointmentId(null);
          }}
        />
      )}
    </AdminLayout>
  );
};

export default AdminPatientDetails;

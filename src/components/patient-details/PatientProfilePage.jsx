import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaBed, FaCalendarAlt, FaStethoscope, FaVial } from 'react-icons/fa';
import { MdPregnantWoman } from 'react-icons/md';
import KolakLoader from '@/components/common/KolakLoader';
import PatientDetailsCard from '@/components/common/PatientDetailsCard';
import CurrentVitalsCard from '@/components/doctor/patient/CurrentVitalsCard';
import GeneralInfoCard from '@/components/frontdesk/patients/GeneralInfoCard';
import AdditionalInfoCard from '@/components/frontdesk/patients/AdditionalInfoCard';
import HmoDependantsSection from '@/components/frontdesk/patients/HmoDependantsSection';
import WhatChanged from './WhatChanged';
import PatientBillsHistory from '@/components/frontdesk/patients/PatientBillsHistory';
import ViewPatientModal from '@/components/frontdesk/modal/ViewPatientModal';
import SendPatientModal from '@/components/modals/SendPatientModal';
import AdjustDiscountModal from '@/components/modals/AdjustDiscountModal';
import {
  AntenatalDetailModal,
  AppointmentDetailsModal,
  ConsultationDetailModal,
  LabResultDetailsModal,
} from '@/components/modals';
import usePatientProfile from '@/hooks/usePatientProfile';
import usePatientBills from '@/hooks/usePatientBills';
import { isMaleGender } from '@/utils/gender';
import { deleteAnteNatalRecord } from '@/services/api/anteNatalAPI';
import { deleteConsultation } from '@/services/api/consultationAPI';
import { confirmAndDelete, usePatientManager } from './PatientManager';
import { RecordList, Section, SectionNav } from './Section';
import { admissionRow, antenatalRow, appointmentRow, consultationRow, labResultRow } from './recordRows';

/**
 * The patient details page shared by front desk, admin, HR and super admin.
 * Each role's page only says what that role can see and do.
 */
const PatientProfilePage = ({
  basePath,
  listPath,
  sendRoles = null,
  afterSend,
  canManage = false,
  canDelete = false,
  canTransfer = false,
  canDiscount = false,
  withAdmissions = false,
  withLabResults = false,
}) => {
  const navigate = useNavigate();
  // Opened from another list, such as Attended Today: the arrow goes back there
  const back = useLocation().state?.back;
  const profile = usePatientProfile({ listPath, withAdmissions, withLabResults });
  const { patient, patientId, subject, dependantId, isDependant, records, recordsLoading } = profile;
  const billing = usePatientBills(patientId, dependantId);
  const manager = usePatientManager({
    profile,
    canDelete,
    onDeleted: () => navigate(listPath),
    onDependantDeleted: () => navigate(`${basePath}/${patientId}`, { replace: true }),
    onBillCreated: billing.reload,
  });
  // The record whose window is open: { type, record }
  const [opened, setOpened] = useState(null);
  const show = (type) => (record) => setOpened({ type, record });
  const close = () => setOpened(null);
  const openedOf = (type) => (opened?.type === type ? opened.record : null);

  if (profile.notFound) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-lg font-semibold">Patient not found</h1>
        <p className="mt-1 text-sm text-base-content/60">This record may have been removed.</p>
        <Link to={listPath} className="btn btn-primary mt-4 rounded-xl">Back to patients</Link>
      </div>
    );
  }
  if (!patient) return <KolakLoader fullscreen text="Loading patient details..." />;

  const openAdmission = (admission) =>
    navigate(`/superadmin/admitted/patient/${patientId}${isDependant ? `/dependant/${dependantId}` : ''}`, {
      state: {
        patientSnapshot: patient,
        admission,
        ...(isDependant ? { dependantId, dependantSnapshot: subject } : {}),
      },
    });

  const deleteRecord = async (list, record, name, request) => {
    const removed = await confirmAndDelete(
      `Delete this ${name}? It will leave the patient's record for every staff member, and you cannot undo this here. Orders, results and bills already made from it are kept.`,
      request,
      `${name[0].toUpperCase()}${name.slice(1)} deleted`
    );
    if (removed) profile.removeRecord(list, record.id || record._id);
  };

  const lists = [
    {
      id: 'consultations',
      title: 'Consultations',
      icon: FaStethoscope,
      records: records.consultations,
      empty: 'No consultations yet.',
      toRow: consultationRow,
      onOpen: show('consultation'),
      onDelete: canDelete
        ? (record) =>
            deleteRecord('consultations', record, 'consultation', () => deleteConsultation(record.id || record._id))
        : undefined,
    },
    // Antenatal records are for women only: hidden for male patients and dependants
    !isMaleGender(subject.gender) && {
      id: 'antenatal',
      title: 'Antenatal',
      icon: MdPregnantWoman,
      records: records.antenatal,
      empty: 'No antenatal records.',
      toRow: antenatalRow,
      onOpen: show('antenatal'),
      onDelete: canDelete
        ? (record) =>
            deleteRecord('antenatal', record, 'antenatal record', () => deleteAnteNatalRecord(patientId, record._id || record.id))
        : undefined,
    },
    {
      id: 'appointments',
      title: 'Appointments',
      icon: FaCalendarAlt,
      records: records.appointments,
      empty: 'No appointments yet.',
      toRow: appointmentRow,
      onOpen: show('appointment'),
    },
    withAdmissions && {
      id: 'admissions',
      title: 'Admissions',
      icon: FaBed,
      records: records.admissions,
      empty: 'No admissions.',
      toRow: admissionRow,
      onOpen: openAdmission,
    },
    withLabResults && {
      id: 'lab-results',
      title: 'Lab and scan results',
      label: 'Lab results',
      icon: FaVial,
      records: records.labResults,
      empty: 'No lab or scan results.',
      toRow: labResultRow,
      onOpen: show('labResult'),
    },
  ].filter(Boolean);

  const sections = [
    { id: 'personal', label: 'Personal' },
    { id: 'next-of-kin', label: 'Next of kin' },
    { id: 'hmo', label: 'HMO' },
    ...lists.map((list) => ({ id: list.id, label: list.label || list.title, count: list.records.length })),
    { id: 'billing', label: 'Billing', count: billing.bills.length },
    { id: 'what-changed', label: 'What changed' },
  ];
  const billingPath = `${basePath}/${patientId}/billing${isDependant ? `?dependantId=${dependantId}` : ''}`;
  const openedAppointment = openedOf('appointment');

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Link to={back?.to || listPath} state={back?.state} className="btn btn-ghost btn-circle btn-sm" aria-label="Go back" title="Go back">
            <FaArrowLeft />
          </Link>
          <h1 className="text-xl font-semibold sm:text-2xl">{isDependant ? 'Dependant details' : 'Patient details'}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sendRoles && (
            <SendPatientModal
              patientId={patientId}
              patient={subject}
              onUpdated={() => (afterSend ? navigate(afterSend) : profile.refresh())}
              allowedRoles={sendRoles}
              defaultDependantId={dependantId}
              defaultDependantLabel={subject.fullName}
              lockSubject={isDependant}
              containerClass=""
              buttonClassName="btn btn-primary btn-sm rounded-xl"
            />
          )}
          {canManage && (
            <>
              <button type="button" onClick={manager.sendToCashier} className="btn btn-outline btn-sm rounded-xl">Send to cashier</button>
              <button type="button" onClick={manager.sendToHmo} className="btn btn-outline btn-sm rounded-xl">Send to HMO</button>
            </>
          )}
          {sendRoles && (
            <ViewPatientModal
              patientId={patientId}
              patient={patient}
              enableTransfer={canTransfer}
              onTransferSuccess={(moved, result) =>
                navigate(
                  moved?.type === 'dependant'
                    ? `${basePath}/${result.patientId}`
                    : `${basePath}/${result.guardianPatientId}?dependantId=${result.patientId}`
                )
              }
            />
          )}
          {canManage && (
            <button type="button" onClick={manager.edit} className="btn btn-outline btn-sm rounded-xl">Edit details</button>
          )}
          {canDelete && (
            <button type="button" onClick={manager.remove} className="btn btn-ghost btn-sm rounded-xl text-error">Delete</button>
          )}
        </div>
      </div>

      <div className="[&>*]:mb-0">
        <PatientDetailsCard patient={subject} summarySubject={subject} isViewingDependant={isDependant} />
      </div>
      <SectionNav sections={sections} />
      <div className="[&>*]:mb-0">
        <CurrentVitalsCard
          patient={{ ...subject, isDependant }}
          latest={records.latestVital}
          loading={recordsLoading}
          buttonHidden
        />
      </div>

      <GeneralInfoCard id="personal" patient={subject} />
      <AdditionalInfoCard id="next-of-kin" patient={subject} />
      <HmoDependantsSection
        id="hmo"
        patient={patient}
        viewingDependantId={dependantId}
        readOnly={!canManage}
        baseRoute={basePath}
        {...(canManage ? manager.hmoActions : {})}
      />

      {lists.map(({ id, title, icon, records: items, empty, toRow, onOpen, onDelete }) => (
        <Section key={id} id={id} icon={icon} title={title} count={items.length}>
          <RecordList
            key={`${patientId}-${dependantId}`}
            records={items}
            loading={recordsLoading}
            empty={empty}
            onDelete={onDelete}
            toRow={(record, index) => ({ ...toRow(record, items.length - index), onOpen: () => onOpen(record) })}
          />
        </Section>
      ))}

      <PatientBillsHistory
        id="billing"
        billing={billing}
        viewAllPath={billingPath}
        onDiscount={canDiscount ? show('discount') : undefined}
      />

      <WhatChanged patientId={patientId} dependantId={dependantId} />

      {canManage && manager.modals}

      {openedOf('consultation') && (
        <ConsultationDetailModal consultation={openedOf('consultation')} onClose={close} />
      )}
      {openedOf('antenatal') && (
        <AntenatalDetailModal
          antenatalRecord={openedOf('antenatal')}
          patientId={patientId}
          patient={patient}
          onClose={close}
        />
      )}
      <AppointmentDetailsModal
        isOpen={Boolean(openedAppointment)}
        onClose={close}
        appointmentId={openedAppointment?.id || openedAppointment?._id || openedAppointment?.appointmentId || null}
        onUpdated={profile.updateAppointmentStatus}
      />
      {withLabResults && (
        <LabResultDetailsModal
          isOpen={Boolean(openedOf('labResult'))}
          onClose={close}
          labResult={openedOf('labResult')}
        />
      )}
      {canDiscount && (
        <AdjustDiscountModal
          isOpen={Boolean(openedOf('discount'))}
          onClose={close}
          billing={openedOf('discount')}
          patientName={subject.fullName}
          approverRole="Super Admin"
          onSuccess={billing.reload}
        />
      )}
    </div>
  );
};

export default PatientProfilePage;

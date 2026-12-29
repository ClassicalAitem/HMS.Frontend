import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  AddDependantModal,
  AddHmoModal,
  EditDependantModal,
  EditHmoModal,
  EditPatientModal,
} from '@/components/modals';
import CreateBillModal from '@/components/modals/CreateBillModal';
import SendToHmoModal from '@/components/modals/SendToHmoModal';
import { deleteHmo } from '@/services/api/hmoAPI';
import { deletePatient } from '@/services/api/patientsAPI';
import { deleteDependant } from '@/services/api/dependantAPI';
import { getErrorMessage } from '@/utils/errorHandler';

export const confirmAndDelete = async (question, remove, done) => {
  if (!window.confirm(question)) return false;
  try {
    await remove();
    toast.success(done);
    return true;
  } catch (error) {
    toast.error(getErrorMessage(error));
    return false;
  }
};

const KEPT = 'Past bills and medical records are kept for the hospital, but you cannot undo this here.';

const deletePatientQuestion = (patient) => {
  const name = [patient?.firstName, patient?.lastName].filter(Boolean).join(' ') || 'this patient';
  const count = patient?.dependants?.length || 0;
  const others = count ? ` and the ${count === 1 ? 'dependant' : `${count} dependants`} on their card` : '';
  return `Delete ${name}${others}? ${KEPT}`;
};

/** The windows for editing a patient, their HMO plans and dependants, and for billing them. */
export const usePatientManager = ({ profile, canDelete, onDeleted, onDependantDeleted, onBillCreated }) => {
  const { patient, patientId, subject, dependantId, isDependant, refresh } = profile;
  const [open, setOpen] = useState(null);
  // Whose HMO plan is being added or edited: null means the main patient
  const [hmoDependantId, setHmoDependantId] = useState(null);

  const close = () => setOpen(null);
  const saved = () => {
    refresh();
    close();
  };
  const openHmo = (name, dependant = null) => {
    setHmoDependantId(dependant?.id || null);
    setOpen(name);
  };

  const edit = () => setOpen(isDependant ? 'editDependant' : 'editPatient');
  const sendToCashier = () => setOpen('createBill');
  const sendToHmo = () => setOpen('sendToHmo');

  const removePatient = async () => {
    const removed = await confirmAndDelete(
      deletePatientQuestion(patient),
      () => deletePatient(patientId),
      'Patient deleted'
    );
    if (removed) onDeleted?.();
  };

  const removeDependant = async (dependant) => {
    const name = [dependant.firstName, dependant.lastName].filter(Boolean).join(' ') || 'this dependant';
    const removed = await confirmAndDelete(
      `Delete the dependant ${name}? ${KEPT}`,
      () => deleteDependant(dependant.id),
      'Dependant deleted'
    );
    if (!removed) return;
    // Their own page no longer exists, so go back to the main patient
    if (String(dependant.id) === String(dependantId)) onDependantDeleted?.();
    refresh();
  };

  const hmoActions = {
    onAddHmo: () => openHmo('addHmo'),
    onEditHmo: () => openHmo('editHmo'),
    onAddHmoForDependant: (dependant) => openHmo('addHmo', dependant),
    onEditHmoForDependant: (dependant) => openHmo('editHmo', dependant),
    onAddDependant: () => setOpen('addDependant'),
    onEditDependant: () => setOpen('editDependant'),
    onDeleteHmo: async (hmo) => {
      const removed = await confirmAndDelete(
        `Delete the ${hmo.provider || 'HMO'} plan?`,
        () => deleteHmo(hmo.id),
        'HMO plan deleted'
      );
      if (removed) refresh();
    },
    onDeleteDependant: canDelete ? removeDependant : undefined,
  };

  const modals = patient && (
    <>
      <EditPatientModal isOpen={open === 'editPatient'} onClose={close} patient={patient} onSave={saved} />
      <AddHmoModal
        isOpen={open === 'addHmo'}
        onClose={close}
        patient={patient}
        dependantId={hmoDependantId}
        onSuccess={saved}
      />
      <EditHmoModal
        isOpen={open === 'editHmo'}
        onClose={close}
        patient={{
          ...patient,
          hmos: (patient.hmos || []).filter((hmo) =>
            hmoDependantId ? hmo.dependantId === hmoDependantId : !hmo.dependantId
          ),
        }}
        onSuccess={saved}
      />
      <AddDependantModal isOpen={open === 'addDependant'} onClose={close} patient={patient} onSuccess={saved} />
      <EditDependantModal
        isOpen={open === 'editDependant'}
        onClose={close}
        patient={patient}
        initialDependantId={dependantId}
        onSuccess={saved}
      />
      <CreateBillModal
        isOpen={open === 'createBill'}
        onClose={close}
        patientId={patientId}
        dependantId={dependantId}
        onSuccess={onBillCreated}
        defaultItems={[]}
      />
      <SendToHmoModal
        isOpen={open === 'sendToHmo'}
        onClose={close}
        patientId={patientId}
        dependantId={dependantId}
        patientName={subject.fullName}
        doctorName="Doctor"
        consultationDate={new Date().toLocaleDateString()}
        visitReason=""
        diagnosis=""
        defaultItems={[]}
        onSentSuccessfully={saved}
      />
    </>
  );

  const remove = () => (isDependant ? removeDependant(subject) : removePatient());

  return { edit, sendToCashier, sendToHmo, remove, hmoActions, modals };
};

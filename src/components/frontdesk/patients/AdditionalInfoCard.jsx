import React from 'react';
import { FaUserFriends } from 'react-icons/fa';
import { Field, Section } from '@/components/patient-details/Section';

const AdditionalInfoCard = ({ id, patient, isTransitionLoading }) => {
  const kin = patient?.nextOfKin;
  return (
    <Section id={id} icon={FaUserFriends} title="Next of kin">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name" value={kin?.name} loading={isTransitionLoading} />
        <Field label="Relationship" value={kin?.relationship} loading={isTransitionLoading} capitalize />
        <Field label="Phone number" value={kin?.phone} loading={isTransitionLoading} />
        <Field label="Address" value={kin?.address} loading={isTransitionLoading} className="sm:col-span-2 lg:col-span-3" />
      </dl>
    </Section>
  );
};

export default AdditionalInfoCard;

import React from 'react';
import { FaUser } from 'react-icons/fa';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { Field, Section } from '@/components/patient-details/Section';

const GeneralInfoCard = ({ id, patient, isTransitionLoading }) => {
  const fields = [
    { label: 'Middle name', value: patient?.middleName },
    { label: 'Date of birth', value: patient?.dob && formatNigeriaDate(patient.dob) },
    { label: 'Email', value: patient?.email },
    { label: 'Country', value: patient?.country || 'Nigeria', capitalize: true },
    { label: 'State of origin', value: patient?.stateOfOrigin, capitalize: true },
    { label: 'Town or city', value: patient?.town, capitalize: true },
    { label: 'LGA or district', value: patient?.LGA, capitalize: true },
    { label: 'Registered', value: patient?.createdAt && formatNigeriaDate(patient.createdAt) },
    { label: 'Last updated', value: patient?.updatedAt && formatNigeriaDate(patient.updatedAt) },
    { label: 'Address', value: patient?.address, className: 'sm:col-span-2 lg:col-span-3' },
  ];
  return (
    <Section id={id} icon={FaUser} title="Personal information">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => <Field key={field.label} {...field} loading={isTransitionLoading} />)}
      </dl>
    </Section>
  );
};

export default GeneralInfoCard;

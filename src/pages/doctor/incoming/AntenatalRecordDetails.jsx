import React from 'react';
import AntenatalRecordView from '@/components/antenatal/AntenatalRecordView';
import { DoctorLayout } from '@/components/doctor/doctor';

const AntenatalRecordDetails = () => (
  <DoctorLayout>
    <AntenatalRecordView basePath="/dashboard/doctor" />
  </DoctorLayout>
);

export default AntenatalRecordDetails;

import React from 'react';
import AntenatalRecordView from '@/components/antenatal/AntenatalRecordView';
import MedicalDirectorLayout from '@/layouts/medical-director/MedicalDirectorLayout';

const AntenatalRecordDetails = () => (
  <MedicalDirectorLayout>
    <AntenatalRecordView basePath="/dashboard/medical-director" />
  </MedicalDirectorLayout>
);

export default AntenatalRecordDetails;

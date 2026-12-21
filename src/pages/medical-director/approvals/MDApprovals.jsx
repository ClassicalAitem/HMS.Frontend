import React from 'react'
import { MedicalDirectorLayout } from '@/layouts/medical-director'
import AdmitWithoutPaymentApprovals from '@/components/admitted/AdmitWithoutPaymentApprovals'

const MDApprovals = () => (
  <MedicalDirectorLayout>
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      <AdmitWithoutPaymentApprovals />
    </div>
  </MedicalDirectorLayout>
)

export default MDApprovals

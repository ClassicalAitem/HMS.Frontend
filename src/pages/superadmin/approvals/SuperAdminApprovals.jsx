import React from 'react'
import { SuperAdminLayout } from '@/layouts/superadmin'
import AdmitWithoutPaymentApprovals from '@/components/admitted/AdmitWithoutPaymentApprovals'

const SuperAdminApprovals = () => (
  <SuperAdminLayout>
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      <AdmitWithoutPaymentApprovals />
    </div>
  </SuperAdminLayout>
)

export default SuperAdminApprovals

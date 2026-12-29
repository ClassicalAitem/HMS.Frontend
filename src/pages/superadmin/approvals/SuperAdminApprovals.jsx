import React from 'react'
import { SuperAdminLayout } from '@/layouts/superadmin'
import AdmitWithoutPaymentApprovals from '@/components/admitted/AdmitWithoutPaymentApprovals'
import DischargeApprovals from '@/components/admitted/DischargeApprovals'
import ExpenseApprovals from '@/components/accountant/ExpenseApprovals'

const SuperAdminApprovals = () => (
  <SuperAdminLayout>
    <div className="mx-auto w-full max-w-5xl space-y-10 p-4 sm:p-6">
      <DischargeApprovals />
      <div className="border-t border-base-200" />
      <AdmitWithoutPaymentApprovals />
      <div className="border-t border-base-200" />
      <ExpenseApprovals />
    </div>
  </SuperAdminLayout>
)

export default SuperAdminApprovals

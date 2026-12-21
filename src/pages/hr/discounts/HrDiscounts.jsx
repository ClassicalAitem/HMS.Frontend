import React from 'react'
import { HrLayout } from '@/layouts/hr'
import GiveDiscount from '@/components/billing/GiveDiscount'

const HrDiscounts = () => (
  <HrLayout>
    <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
      <GiveDiscount />
    </div>
  </HrLayout>
)

export default HrDiscounts

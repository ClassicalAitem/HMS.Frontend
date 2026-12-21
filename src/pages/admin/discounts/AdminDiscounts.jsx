import React from 'react'
import { AdminLayout } from '@/layouts/admin'
import GiveDiscount from '@/components/billing/GiveDiscount'

const AdminDiscounts = () => (
  <AdminLayout>
    <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
      <GiveDiscount />
    </div>
  </AdminLayout>
)

export default AdminDiscounts

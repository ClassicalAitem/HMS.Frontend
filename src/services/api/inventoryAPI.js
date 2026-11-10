import apiClient from './apiClient'

export const getInventories = async () => {
  try {
    const response = await apiClient.get('/inventory')
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: getInventories error', err)
    throw err
  }
}

export const getInventory = async (id) => {
  try {
    const response = await apiClient.get(`/inventory/${id}`)
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: getInventory error', err)
    throw err
  }
}

export const createInventory = async (payload) => {
  try {
    const requiredFields = ['name']
    for (const field of requiredFields) {
      if (!payload[field]) {
        throw new Error(`Missing required field: ${field}`)
      }
    }
    const response = await apiClient.post('/inventory', payload)
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: createInventory error', err)
    throw err
  }
}

export const updateInventory = async (id, payload) => {
  try {
    const response = await apiClient.patch(`/inventory/${id}`, payload)
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: updateInventory error', err)
    throw err
  }
}

export const restockInventory = async (id, payload) => {
  try {
    const response = await apiClient.patch(`/inventory/restockInventory/${id}`, payload)
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: restockInventory error', err)
    throw err
  }
}

export const getAllInventoryTransactions = async () => {
  try {
    const response = await apiClient.get('/inventory/InventoryTransaction/transactions')
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: getAllInventoryTransactions error', err)
    throw err
  }
}

export const getInventoryTransaction = async (id) => {
  try {
    const response = await apiClient.get(`/inventory/InventoryTransaction/transaction/${id}`)
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: getInventoryTransaction error', err)
    throw err
  }
}

export const reduceInventory = async (id, payload) => {
  try {
    const response = await apiClient.patch(`/inventory/reduceInventory/${id}`, payload)
    return response.data ?? response
  } catch (err) {
    if (err?.response?.status === 404) {
      console.warn('reduceInventory endpoint returned 404, falling back to updateInventory')
      const currentStock = Number(payload.currentStock) || 0
      const packSize = Number(payload.packSize) || 1
      let reduceUnits = 0
      if (payload.packs !== undefined && payload.packs !== null && payload.packs !== '') {
        reduceUnits = Number(payload.packs) * packSize
      } else if (payload.quantity !== undefined && payload.quantity !== null && payload.quantity !== '') {
        reduceUnits = Number(payload.quantity)
      }
      const newStock = Math.max(0, currentStock - reduceUnits)
      const fallbackRes = await apiClient.patch(`/inventory/${id}`, { stock: newStock })
      return fallbackRes.data ?? fallbackRes
    }
    console.error('inventoryAPI: reduceInventory error', err)
    throw err
  }
}

export const deleteInventory = async (id) => {
  try {
    const response = await apiClient.delete(`/inventory/${id}`)
    return response.data ?? response
  } catch (err) {
    console.error('inventoryAPI: deleteInventory error', err)
    throw err
  }
}
export default {
  getInventories,
  getInventory,
  createInventory,
  updateInventory,
  restockInventory,
  reduceInventory,
  getAllInventoryTransactions,
  getInventoryTransaction,
  deleteInventory
}

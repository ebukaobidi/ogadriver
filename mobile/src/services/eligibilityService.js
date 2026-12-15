import { api, Storage } from '../api/api';
import { createPendingActionStore } from '../utils/pendingActionStore';

const store = createPendingActionStore(Storage);

/**
 * Fetch authoritative driver eligibility & optional commercial quote from backend.
 */
export async function getDriverEligibility(activity = null, opportunityId = null) {
  const params = {};
  if (activity) params.activity = activity;
  if (opportunityId) params.opportunity_id = opportunityId;
  const response = await api.get('/drivers/eligibility', { params });
  return response?.data?.data || response?.data || null;
}

/**
 * Persist explicit Partner service participation preference (professional_hire | ride | dual_service).
 */
export async function updateServicePreference(driverId, serviceCategory) {
  const response = await api.put(`/drivers/${driverId}/service-preference`, {
    service_category: serviceCategory,
  });
  return response?.data?.data || response?.data || null;
}

/**
 * Persist non-sensitive commercial action context STRICTLY scoped to a valid accountId
 * using Storage.setItemAsync (matching mobile/src/api/api.js).
 */
export async function savePendingCommercialAction(context, accountId) {
  const result = await store.save(context, accountId);
  return result.saved;
}

/**
 * Retrieve pending commercial action ONLY for the exact authenticated accountId
 * using Storage.getItemAsync.
 */
export async function getPendingCommercialAction(activeAccountId) {
  return await store.get(activeAccountId);
}

/**
 * Clear pending commercial action on logout, account switch, or completion
 * using Storage.deleteItemAsync.
 */
export async function clearPendingCommercialAction(accountId = null) {
  return await store.clear(accountId);
}

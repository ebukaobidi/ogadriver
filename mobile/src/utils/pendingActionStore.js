/**
 * Pure account-scoped pending commercial action store (Phase 06.1).
 * Uses the exact Expo/api.js Storage async interface:
 *   - setItemAsync(key, value)
 *   - getItemAsync(key)
 *   - deleteItemAsync(key)
 */

export const KEY_PREFIX = 'ogadriver_pending_commercial_action_';
export const ACTIVE_ACCOUNT_KEY = 'ogadriver_pending_commercial_active_account';
export const CONTEXT_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const ALLOWED_RETURN_SCREENS = ['DriverJobs', 'NaijaDriverHome', 'Earnings', 'DriverProfile', 'DriverSubscription', 'DriverWallet'];

export function createPendingActionStore(storage) {
  async function save(context, accountId) {
    if (!accountId || !context || !context.activity) {
      return { saved: false, reason: 'MISSING_ACCOUNT_OR_ACTIVITY' };
    }
    const safeAccountId = String(accountId).trim();
    if (!safeAccountId) {
      return { saved: false, reason: 'INVALID_ACCOUNT_ID' };
    }

    const returnScreen = ALLOWED_RETURN_SCREENS.includes(context.returnScreen)
      ? context.returnScreen
      : 'DriverJobs';

    const payload = {
      accountId: safeAccountId,
      continuationId: context.continuationId || `PEND_${Date.now()}_${safeAccountId}`,
      activity: String(context.activity),
      originScreen: context.originScreen || context.returnScreen || null,
      createdAt: Date.now(),
      jobId: context.jobId ? String(context.jobId) : null,
      contractId: context.contractId ? String(context.contractId) : null,
      planId: context.planId ? String(context.planId) : null,
      quoteId: context.quoteId ? String(context.quoteId) : null,
      idempotencyKey: context.idempotencyKey ? String(context.idempotencyKey) : null,
      payload: context.payload && typeof context.payload === 'object' ? context.payload : null,
      returnScreen,
      expiresAt: Date.now() + CONTEXT_TTL_MS,
    };

    try {
      await storage.setItemAsync(`${KEY_PREFIX}${safeAccountId}`, JSON.stringify(payload));
      await storage.setItemAsync(ACTIVE_ACCOUNT_KEY, safeAccountId);
      return { saved: true, payload };
    } catch (err) {
      return { saved: false, reason: 'STORAGE_WRITE_FAILED', error: err?.message || 'Storage error' };
    }
  }

  async function get(activeAccountId) {
    if (!activeAccountId) return null;
    const safeAccountId = String(activeAccountId).trim();
    if (!safeAccountId) return null;

    try {
      const raw = await storage.getItemAsync(`${KEY_PREFIX}${safeAccountId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        parsed.accountId !== safeAccountId ||
        !parsed.expiresAt ||
        Date.now() > parsed.expiresAt
      ) {
        await clear(safeAccountId);
        return null;
      }
      return parsed;
    } catch (err) {
      return null;
    }
  }

  async function clear(accountId = null) {
    try {
      const targetId = accountId
        ? String(accountId).trim()
        : await storage.getItemAsync(ACTIVE_ACCOUNT_KEY);
      if (targetId) {
        await storage.deleteItemAsync(`${KEY_PREFIX}${targetId}`);
      }
      await storage.deleteItemAsync(ACTIVE_ACCOUNT_KEY);
      return true;
    } catch (err) {
      return false;
    }
  }

  return { save, get, clear };
}

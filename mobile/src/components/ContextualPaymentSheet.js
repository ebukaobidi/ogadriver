import React from 'react';
import { Modal, View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getThemeTokens, SPACING, RADII, TYPOGRAPHY, BRAND_COLORS } from '../theme/tokens';

export function formatKoboAsNgn(kobo) {
  if (typeof kobo !== 'number' || !Number.isFinite(kobo)) return null;
  const naira = Math.trunc(kobo / 100);
  const rem = Math.abs(kobo % 100);
  return rem === 0 ? `₦${naira.toLocaleString()}` : `₦${naira.toLocaleString()}.${String(rem).padStart(2, '0')}`;
}

/**
 * ContextualPaymentSheet (Phase 04.1)
 *
 * - Strictly integer kobo arithmetic (no silent fallback to 0 or 5000).
 * - Requires validated server quote; unavailable quote renders an error + refresh state.
 * - Duplicate-tap protection via `submitting` state.
 */
export default function ContextualPaymentSheet({
  visible,
  activityLabel,
  quote = null,
  loading = false,
  submitting = false,
  error = null,
  onRefreshQuote,
  onFundWallet,
  onConfirmAction,
  onDismiss,
}) {
  const { isDark } = useTheme();
  const t = getThemeTokens(isDark);

  const hasValidQuote =
    quote &&
    typeof quote.charge_kobo === 'number' &&
    typeof quote.wallet_balance_kobo === 'number' &&
    typeof quote.min_deposit_kobo === 'number';

  const effectiveChargeKobo = hasValidQuote ? quote.charge_kobo : null;
  const availableKobo = hasValidQuote ? quote.wallet_balance_kobo : null;
  const minDepositKobo = hasValidQuote ? quote.min_deposit_kobo : null;
  const sufficientBalance = hasValidQuote ? availableKobo >= effectiveChargeKobo : false;

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="slide"
      onRequestClose={submitting ? undefined : onDismiss}
      accessibilityViewIsModal
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: t.elevatedSurface, borderColor: t.border }]}>
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={BRAND_COLORS.primary} />
              <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>
                Fetching authoritative pricing...
              </Text>
            </View>
          ) : error || !hasValidQuote ? (
            <View style={styles.centerBox}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: t.textPrimary }]}>
                Quote Unavailable
              </Text>
              <Text style={[TYPOGRAPHY.body, { color: t.textSecondary, textAlign: 'center' }]}>
                {error || 'Unable to verify pricing right now. Please try again.'}
              </Text>
              {onRefreshQuote && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={onRefreshQuote}
                  style={[styles.primaryBtn, { backgroundColor: t.primaryAction, alignSelf: 'stretch' }]}
                >
                  <Text style={[TYPOGRAPHY.button, { color: '#ffffff' }]}>Retry</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                accessibilityRole="button"
                onPress={onDismiss}
                style={[styles.secondaryBtn, { borderColor: t.border, alignSelf: 'stretch' }]}
              >
                <Text style={[TYPOGRAPHY.button, { color: t.textSecondary }]}>Close</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: t.textPrimary }]} accessibilityRole="header">
                {sufficientBalance ? 'Confirm Action' : 'Insufficient Wallet Balance'}
              </Text>

              <Text style={[TYPOGRAPHY.body, styles.message, { color: t.textSecondary }]}>
                {sufficientBalance
                  ? `You are about to pay ${formatKoboAsNgn(effectiveChargeKobo)} for ${activityLabel}. Remaining balance: ${formatKoboAsNgn(availableKobo - effectiveChargeKobo)}.`
                  : `You need ${formatKoboAsNgn(effectiveChargeKobo)} for ${activityLabel}. Please fund your wallet to continue.`}
              </Text>

              <View style={[styles.summaryBox, { backgroundColor: t.surface, borderColor: t.border }]}>
                <View style={styles.row}>
                  <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>Required fee</Text>
                  <Text style={[TYPOGRAPHY.button, { color: t.textPrimary }]}>{formatKoboAsNgn(effectiveChargeKobo)}</Text>
                </View>
                <View style={styles.row}>
                  <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>Available balance</Text>
                  <Text style={[TYPOGRAPHY.button, { color: t.textPrimary }]}>{formatKoboAsNgn(availableKobo)}</Text>
                </View>
                {!sufficientBalance && (
                  <View style={styles.row}>
                    <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>Minimum wallet deposit</Text>
                    <Text style={[TYPOGRAPHY.button, { color: BRAND_COLORS.primary }]}>{formatKoboAsNgn(minDepositKobo)}</Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ disabled: submitting, busy: submitting }}
                disabled={submitting}
                onPress={sufficientBalance ? onConfirmAction : onFundWallet}
                style={[styles.primaryBtn, { backgroundColor: t.primaryAction, opacity: submitting ? 0.6 : 1 }]}
              >
                <Text style={[TYPOGRAPHY.button, { color: '#ffffff' }]}>
                  {submitting
                    ? 'Processing...'
                    : sufficientBalance
                      ? `Confirm & Pay ${formatKoboAsNgn(effectiveChargeKobo)}`
                      : 'Fund Wallet'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                disabled={submitting}
                onPress={onDismiss}
                style={[styles.secondaryBtn, { borderColor: t.border }]}
              >
                <Text style={[TYPOGRAPHY.button, { color: t.textSecondary }]}>Not Now</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  centerBox: {
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
  },
  message: {
    marginTop: SPACING.xs,
  },
  summaryBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  primaryBtn: {
    minHeight: SPACING.minTouchTarget,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  secondaryBtn: {
    minHeight: SPACING.minTouchTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
});

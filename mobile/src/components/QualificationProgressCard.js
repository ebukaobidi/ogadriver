import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getThemeTokens, SPACING, RADII, TYPOGRAPHY, BRAND_COLORS } from '../theme/tokens';

/**
 * Blocking reason codes that represent actual verification/document requirements.
 * Operational restrictions (ACTIVE_ASSIGNMENT_CONFLICT, ACCOUNT_RESTRICTED) are
 * intentionally excluded from verification progress counts.
 */
export const VERIFICATION_REASON_CODES = [
  'VALID_LICENCE_REQUIRED',
  'IDENTITY_VERIFICATION_REQUIRED',
  'GUARANTOR_REQUIRED',
  'VEHICLE_DOCUMENTS_REQUIRED',
  'ELIGIBLE_VEHICLE_REQUIRED',
];

export function filterVerificationReasons(blockingReasons = []) {
  if (!Array.isArray(blockingReasons)) return [];
  return blockingReasons.filter((r) => r && VERIFICATION_REASON_CODES.includes(r.code));
}

/**
 * QualificationProgressCard (Phase 04.1)
 *
 * Counts ONLY genuine verification/document requirements, never assumes a
 * preliminary status when authoritative status is unavailable, and maps
 * actionable requirements to their real destination screen.
 */
export default function QualificationProgressCard({
  partnerStage,
  blockingReasons = [],
  loading = false,
  error = null,
  onRetry,
  onCompleteNextRequirement,
}) {
  const { isDark } = useTheme();
  const t = getThemeTokens(isDark);

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
        <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>
          Checking verification status...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
        <Text style={[TYPOGRAPHY.supporting, { color: BRAND_COLORS.error }]}>
          Unable to load verification status.
        </Text>
        {onRetry && (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onRetry}
            style={[styles.actionBtn, { backgroundColor: t.primaryAction }]}
          >
            <Text style={[TYPOGRAPHY.button, { color: '#ffffff' }]}>Retry</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const verificationItems = filterVerificationReasons(blockingReasons);
  if (verificationItems.length === 0) {
    return null;
  }

  const nextReason = verificationItems[0];

  return (
    <View
      style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}
      accessibilityRole="summary"
    >
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.sectionTitle, { color: t.textPrimary }]}>
          Verification Progress
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: BRAND_COLORS.amber }]}>
          {verificationItems.length} {verificationItems.length === 1 ? 'requirement' : 'requirements'} remaining
        </Text>
      </View>

      {partnerStage ? (
        <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>
          Status: {String(partnerStage).replace(/_/g, ' ')}
        </Text>
      ) : null}

      <Text style={[TYPOGRAPHY.body, { color: t.textPrimary }]}>
        Next step: {nextReason.message}
      </Text>

      {onCompleteNextRequirement && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Complete next verification requirement"
          onPress={() => onCompleteNextRequirement(nextReason)}
          style={[styles.actionBtn, { backgroundColor: t.primaryAction }]}
        >
          <Text style={[TYPOGRAPHY.button, { color: '#ffffff' }]}>
            Complete Verification
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.cardPadding,
    gap: SPACING.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionBtn: {
    minHeight: SPACING.minTouchTarget,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
});

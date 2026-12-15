import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getThemeTokens, SPACING, RADII, TYPOGRAPHY, BRAND_COLORS } from '../theme/tokens';

export const SERVICE_PREFERENCE_OPTIONS = [
  {
    key: 'professional_hire',
    title: 'Professional Hire Partner',
    description: 'Drive client or corporate vehicles on hourly, daily, or long-term contracts. No personal vehicle required.',
  },
  {
    key: 'ride',
    title: 'Ride Partner',
    description: 'Provide on-demand and scheduled passenger rides using an eligible vehicle.',
  },
  {
    key: 'dual_service',
    title: 'Both Services (Dual-Service)',
    description: 'Participate in both professional Hire contracts and Ride services under one account and one wallet.',
  },
];

/**
 * ServicePreferenceSelector (Phase 04.1)
 *
 * Allows applicants to express interest in Ride or Dual-Service even before
 * vehicle registration is complete (selecting a preference does NOT grant ride
 * eligibility until vehicle documents and Ride subscription are verified).
 */
export default function ServicePreferenceSelector({
  selected,
  hasVehicle = false,
  saving = false,
  onSelect,
}) {
  const { isDark } = useTheme();
  const t = getThemeTokens(isDark);

  return (
    <View style={styles.container} accessibilityRole="radiogroup">
      <Text style={[TYPOGRAPHY.sectionTitle, { color: t.textPrimary }]}>
        Choose your service pathway
      </Text>
      <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary }]}>
        You can update this anytime in your Profile without creating another account.
      </Text>

      {SERVICE_PREFERENCE_OPTIONS.map((opt) => {
        const isSelected = selected === opt.key;
        const needsVehicleLater = opt.key !== 'professional_hire' && !hasVehicle;

        return (
          <TouchableOpacity
            key={opt.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected, busy: saving }}
            disabled={saving}
            onPress={() => onSelect && onSelect(opt.key)}
            style={[
              styles.card,
              {
                backgroundColor: t.surface,
                borderColor: isSelected ? BRAND_COLORS.primary : t.border,
                opacity: saving ? 0.65 : 1,
              },
            ]}
          >
            <View style={styles.headerRow}>
              <Text style={[TYPOGRAPHY.button, { color: t.textPrimary }]}>{opt.title}</Text>
              {isSelected && (
                <Text style={[TYPOGRAPHY.caption, { color: BRAND_COLORS.primary }]}>Selected</Text>
              )}
            </View>
            <Text style={[TYPOGRAPHY.supporting, { color: t.textSecondary, marginTop: SPACING.xs }]}>
              {opt.description}
            </Text>
            {needsVehicleLater && (
              <Text style={[TYPOGRAPHY.caption, { color: BRAND_COLORS.amber, marginTop: SPACING.xs }]}>
                You can select this pathway now; vehicle registration and verification will be required before accepting rides.
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  card: {
    minHeight: SPACING.minTouchTarget,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    padding: SPACING.cardPadding,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});

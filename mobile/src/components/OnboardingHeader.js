import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Shared light-mode onboarding header: back button, title/subtitle, and a
 * 3-step progress indicator. Keeps Register → Vehicle Profile → Verification
 * visually aligned and tells drivers exactly how much is left (reduces drop-off).
 */
export default function OnboardingHeader({ step, title, subtitle, onBack, backDisabled = false }) {
  const insets = useSafeAreaInsets();
  const steps = [1, 2, 3];
  const progress = Math.min(Math.max(step, 1), 3);

  return (
    <View style={[styles.wrap, { paddingTop: Math.max(insets.top + 8, 16) }]}>
      <View style={styles.topRow}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            disabled={backDisabled}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={20} color="#0f172a" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 38 }} />
        )}

        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
        </View>

        <View style={{ width: 38 }} />
      </View>

      {/* Step progress */}
      <View style={styles.progressRow}>
        {steps.map((s) => (
          <View
            key={s}
            style={[
              styles.progressSegment,
              s <= progress ? styles.progressDone : null,
              s === progress ? styles.progressCurrent : null,
            ]}
          />
        ))}
      </View>
      <Text style={styles.stepLabel}>Step {progress} of 3</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
  },
  progressSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e2e8f0',
  },
  progressDone: {
    backgroundColor: '#059669',
  },
  progressCurrent: {
    backgroundColor: '#10b981',
  },
  stepLabel: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
});

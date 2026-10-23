import React, { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaywallPlan } from '../constants/paywall';
import type { PaywallSurface } from '../constants/posthog';
import { PaywallView } from './PaywallView';
import { COLORS } from '../lib/colors';
import { track } from '../lib/posthog';

export function UpgradePaywallSheet({
  visible,
  surface,
  onClose,
  onSelectPlan,
}: {
  visible: boolean;
  surface: PaywallSurface;
  onClose: () => void;
  onSelectPlan: (plan: PaywallPlan) => void;
}) {
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');

  useEffect(() => {
    if (visible) track('paywall_viewed', { surface });
  }, [surface, visible]);

  const handleSelectPlan = (plan: PaywallPlan) => {
    track('paywall_plan_selected', { surface, plan });
    setSelectedPlan(plan);
  };

  const handleContinue = () => {
    track('paywall_continue', { surface, plan: selectedPlan });
    onSelectPlan(selectedPlan);
  };

  const handleClose = () => {
    track('paywall_dismissed', { surface, plan: selectedPlan });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.paper }} edges={['top', 'bottom']}>
        <PaywallView
          selectedPlan={selectedPlan}
          onSelectPlan={handleSelectPlan}
          onContinue={handleContinue}
          onClose={handleClose}
        />
      </SafeAreaView>
    </Modal>
  );
}

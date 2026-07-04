import React, { useState } from 'react';
import { Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaywallPlan } from '../constants/paywall';
import { PaywallView } from './PaywallView';
import { COLORS } from '../lib/colors';

export function UpgradePaywallSheet({
  visible,
  onClose,
  onSelectPlan,
}: {
  visible: boolean;
  onClose: () => void;
  onSelectPlan: (plan: PaywallPlan) => void;
}) {
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');

  const handleSelectPlan = (plan: PaywallPlan) => {
    setSelectedPlan(plan);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.paper }} edges={['top', 'bottom']}>
        <PaywallView
          selectedPlan={selectedPlan}
          onSelectPlan={handleSelectPlan}
          onContinue={() => onSelectPlan(selectedPlan)}
          onClose={onClose}
        />
      </SafeAreaView>
    </Modal>
  );
}

import React, { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAYWALL_LIVE, PaywallPlan } from '../constants/paywall';
import { PaywallView } from './PaywallView';
import { COLORS } from '../lib/colors';
import { type RevenueCatOperationState, type RevenueCatPlanDetails, type RevenueCatResult } from '../../modules/revenueCat';

export function UpgradePaywallSheet({
  visible,
  onClose,
  onPurchase,
  onRestorePurchases,
  revenueCatPlanDetails,
  hasPremiumEntitlement = false,
}: {
  visible: boolean;
  onClose: () => void;
  onPurchase?: (plan: PaywallPlan) => Promise<RevenueCatResult | void>;
  onRestorePurchases?: () => Promise<RevenueCatResult>;
  revenueCatPlanDetails?: RevenueCatPlanDetails | null;
  hasPremiumEntitlement?: boolean;
}) {
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlan>('annual');
  const [billingStatus, setBillingStatus] = useState<RevenueCatOperationState>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBillingStatus(null);
    setBusy(false);
  }, [visible]);

  useEffect(() => {
    if (visible && billingStatus?.status === 'pending' && hasPremiumEntitlement) {
      onClose();
    }
  }, [billingStatus?.status, hasPremiumEntitlement, onClose, visible]);

  const handleSelectPlan = (plan: PaywallPlan) => {
    setSelectedPlan(plan);
  };

  const handlePurchase = async () => {
    if (busy) return;
    if (!onPurchase) {
      setBillingStatus({ status: 'error', message: 'Purchases are unavailable right now.' });
      return;
    }
    setBusy(true);
    const retryingPrice = !PAYWALL_LIVE
      && revenueCatPlanDetails !== undefined
      && !revenueCatPlanDetails?.[selectedPlan]?.localizedPrice;
    setBillingStatus({ status: retryingPrice ? 'refreshing_prices' : 'purchasing' });
    try {
      const result = await onPurchase(selectedPlan);
      if (!result) { onClose(); return; }
      setBillingStatus(result);
      if (result.status === 'purchased') onClose();
    } catch {
      setBillingStatus({ status: 'error', message: 'We could not complete that purchase. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (busy || !onRestorePurchases) return;
    setBusy(true);
    setBillingStatus({ status: 'restoring' });
    try {
      const result = await onRestorePurchases();
      setBillingStatus(result);
      if (result.status === 'restored') onClose();
    } catch {
      setBillingStatus({ status: 'error', message: 'We could not restore purchases. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.paper }} edges={['top', 'bottom']}>
        <PaywallView
          selectedPlan={selectedPlan}
          onSelectPlan={handleSelectPlan}
          onContinue={handlePurchase}
          onClose={onClose}
          onRestorePurchases={onRestorePurchases ? handleRestore : undefined}
          billingStatus={billingStatus}
          revenueCatPlanDetails={revenueCatPlanDetails}
        />
      </SafeAreaView>
    </Modal>
  );
}

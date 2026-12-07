import { useStripe } from '@stripe/stripe-react-native';

export function useStripeBridge() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  return {
    isNativeStripeSupported: true,
    initPaymentSheet,
    presentPaymentSheet,
  };
}

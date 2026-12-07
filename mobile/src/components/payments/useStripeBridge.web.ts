export function useStripeBridge() {
  return {
    isNativeStripeSupported: false,
    initPaymentSheet: async (_params: Record<string, unknown>) => ({
      error: {
        code: 'Failed',
        message: 'Native Stripe PaymentSheet is available on Android & iOS builds. Use Sandbox Demo Mode on Web Preview.',
      },
    }),
    presentPaymentSheet: async () => ({
      error: {
        code: 'Failed',
        message: 'Native Stripe PaymentSheet is unavailable in Web Preview.',
      },
    }),
  };
}

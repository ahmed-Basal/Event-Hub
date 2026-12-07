import React from 'react';
import { StripeProvider } from '@stripe/stripe-react-native';

interface StripeProviderBridgeProps {
  publishableKey: string;
  children: React.ReactElement | React.ReactElement[];
}

export function StripeProviderBridge({ publishableKey, children }: StripeProviderBridgeProps) {
  return <StripeProvider publishableKey={publishableKey}>{children}</StripeProvider>;
}

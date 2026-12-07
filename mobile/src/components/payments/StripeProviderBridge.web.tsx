import React from 'react';

interface StripeProviderBridgeProps {
  publishableKey: string;
  children: React.ReactNode;
}

export function StripeProviderBridge({ children }: StripeProviderBridgeProps) {
  return <>{children}</>;
}

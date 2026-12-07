import React from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { colors } from '@/theme/tokens';

export interface LeafletMapViewProps {
  html: string;
  onSelectActivity: (activityId: string) => void;
}

export function LeafletMapView({ html, onSelectActivity }: LeafletMapViewProps) {
  const handleWebViewMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as { type?: string; id?: string };
      if (parsed.type === 'select' && parsed.id) {
        onSelectActivity(parsed.id);
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <WebView
      originWhitelist={['*']}
      source={{ html }}
      onMessage={handleWebViewMessage}
      style={{ flex: 1, backgroundColor: colors.bg }}
    />
  );
}

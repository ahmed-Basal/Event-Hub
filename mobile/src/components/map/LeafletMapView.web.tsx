import React, { useEffect } from 'react';
import { colors } from '@/theme/tokens';
import type { LeafletMapViewProps } from './LeafletMapView';

export function LeafletMapView({ html, onSelectActivity }: LeafletMapViewProps) {
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      try {
        const raw = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (raw && raw.type === 'select' && typeof raw.id === 'string') {
          onSelectActivity(raw.id);
        }
      } catch {
        // ignore non-JSON messages from browser extensions
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelectActivity]);

  return (
    <iframe
      title="DevMeet Egypt Meetup Map"
      srcDoc={html}
      style={{
        width: '100%',
        height: '100%',
        border: 0,
        backgroundColor: colors.bg,
      }}
      sandbox="allow-scripts allow-same-origin"
    />
  );
}

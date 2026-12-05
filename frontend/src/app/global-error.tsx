'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ background: '#0A0E1A', color: '#FFFFFF', fontFamily: 'sans-serif', padding: '48px', textAlign: 'center' }}>
        <h2>Something went wrong</h2>
        <p style={{ color: '#94A3B8' }}>A critical error occurred. Please reload or try again.</p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            marginTop: '16px',
            padding: '10px 20px',
            borderRadius: '10px',
            border: 'none',
            background: '#6366F1',
            color: '#FFFFFF',
            cursor: 'pointer',
          }}
        >
          Reload
        </button>
      </body>
    </html>
  );
}

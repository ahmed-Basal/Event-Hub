'use client';

import { useEffect } from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Route error:', error);
  }, [error]);

  return (
    <Paper sx={{ maxWidth: 520, mx: 'auto', mt: 6, p: 4, textAlign: 'center', borderRadius: '18px' }}>
      <Typography variant="h5" fontWeight={800} gutterBottom>
        Something went wrong
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={3}>
        An unexpected error occurred while rendering this page.
      </Typography>
      <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1.5 }}>
        <Button variant="contained" onClick={() => reset()}>
          Try Again
        </Button>
        <Button variant="outlined" href="/activities">
          Go to Activities
        </Button>
      </Box>
    </Paper>
  );
}

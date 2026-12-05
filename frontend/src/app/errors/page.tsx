'use client';

import { notFound } from 'next/navigation';
import { Box, Button, Paper, Typography } from '@mui/material';
import { agent } from '@/core/api/client';
import { tokens } from '@/theme/tokens';

export default function TestErrorsPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }
  const trigger = (path: string) => {
    agent.get(path).catch(() => {});
  };

  return (
    <Paper sx={{ maxWidth: 720, mx: 'auto', p: { xs: 3, sm: 4 }, borderRadius: '18px' }}>
      <Typography variant="h5" fontWeight={700} color={tokens.primaryLight} mb={3}>
        API Error Diagnostics
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
        <Button variant="outlined" onClick={() => trigger('/buggy/not-found')}>
          Not Found (404)
        </Button>
        <Button variant="outlined" onClick={() => trigger('/buggy/bad-request')}>
          Bad Request (400)
        </Button>
        <Button variant="outlined" onClick={() => trigger('/buggy/server-error')}>
          Server Error (500)
        </Button>
        <Button variant="outlined" onClick={() => trigger('/buggy/unauthorised')}>
          Unauthorized (401)
        </Button>
      </Box>
    </Paper>
  );
}

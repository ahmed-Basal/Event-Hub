'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import {
  CreditCard as CreditCardIcon,
  Lock as LockIcon,
} from '@mui/icons-material';
import { toast } from 'react-toastify';
import { formatActivityPrice } from '@modules/activities';
import { paymentsApi } from '@modules/payments';
import { tokens } from '@/theme/tokens';

function DemoCheckoutContent() {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get('orderId') || '';

  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ['payments', 'order-status', orderId],
    queryFn: () => paymentsApi.getOrderStatus(orderId),
    enabled: Boolean(orderId),
  });

  const payMutation = useMutation({
    mutationFn: () => paymentsApi.sandboxComplete(orderId),
    onSuccess: () => {
      toast.success('Payment confirmed!');
      router.push(`/payment/success?orderId=${encodeURIComponent(orderId)}&sandbox=true`);
    },
  });

  const fillTestCard = () => {
    setCardName('Ahmed Saad');
    setCardNumber('4242 4242 4242 4242');
    setExpiry('12/28');
    setCvc('424');
    setFormError(null);
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = cardNumber.replace(/\s+/g, '');
    if (cardName.trim().length < 2) {
      setFormError('Please enter the cardholder name.');
      return;
    }
    if (!/^\d{13,19}$/.test(digits)) {
      setFormError('Please enter a valid 13–19 digit card number (or click Use Test Card).');
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry.trim())) {
      setFormError('Please enter expiry in MM/YY format (e.g. 12/28).');
      return;
    }
    if (!/^\d{3,4}$/.test(cvc.trim())) {
      setFormError('Please enter a 3 or 4 digit CVC.');
      return;
    }
    setFormError(null);
    payMutation.mutate();
  };

  if (!orderId) {
    return (
      <Paper sx={{ maxWidth: 520, mx: 'auto', p: 4, textAlign: 'center', borderRadius: '18px' }}>
        <Typography variant="h6" fontWeight={700} gutterBottom>
          Invalid Checkout Link
        </Typography>
        <Button component={Link} href="/activities" variant="outlined">
          Back to Meetups
        </Button>
      </Paper>
    );
  }

  if (isLoading) {
    return (
      <Paper sx={{ maxWidth: 520, mx: 'auto', p: 5, textAlign: 'center', borderRadius: '18px' }}>
        <CircularProgress />
        <Typography variant="body2" color="text.secondary" mt={2}>
          Loading checkout details...
        </Typography>
      </Paper>
    );
  }

  if (isError || !order) {
    return (
      <Paper sx={{ maxWidth: 520, mx: 'auto', p: 4, textAlign: 'center', borderRadius: '18px' }}>
        <Typography variant="h6" fontWeight={700} color={tokens.accent} gutterBottom>
          Order not found
        </Typography>
        <Button component={Link} href="/activities" variant="outlined">
          Back to Meetups
        </Button>
      </Paper>
    );
  }

  if (order.isPaid) {
    return (
      <Paper sx={{ maxWidth: 520, mx: 'auto', p: 4, textAlign: 'center', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
        <Typography variant="h5" fontWeight={800}>
          This order is already paid
        </Typography>
        <Button component={Link} href="/tickets" variant="contained">
          View My Tickets
        </Button>
      </Paper>
    );
  }

  const priceLabel = formatActivityPrice(order.amount, order.currency);

  return (
    <Paper
      sx={{
        maxWidth: 540,
        mx: 'auto',
        mt: { xs: 2, md: 4 },
        p: { xs: 3, sm: 4 },
        borderRadius: '20px',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
          <CreditCardIcon sx={{ color: tokens.primaryLight }} />
          <Typography variant="h5" fontWeight={800}>
            Ticket Checkout
          </Typography>
        </Box>
        <Chip
          size="small"
          label="Demo Mode • No Real Charge"
          sx={{
            bgcolor: `${tokens.teal}1f`,
            color: tokens.teal,
            border: `1px solid ${tokens.teal}44`,
            fontWeight: 700,
          }}
        />
      </Box>

      <Box
        sx={{
          p: 2,
          borderRadius: '14px',
          bgcolor: tokens.surface2,
          border: `1px solid ${tokens.border}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography variant="caption" color="text.secondary">
            EVENT PASS
          </Typography>
          <Typography variant="subtitle1" fontWeight={700}>
            {order.activityTitle}
          </Typography>
        </Box>
        <Typography variant="h5" fontWeight={900} color={tokens.primaryLight}>
          {priceLabel}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle2" fontWeight={700}>
          Card Details
        </Typography>
        <Button size="small" variant="outlined" onClick={fillTestCard}>
          Use Test Card (4242)
        </Button>
      </Box>

      <Box component="form" onSubmit={handlePay} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <TextField
          label="Cardholder Name"
          placeholder="Ahmed Saad"
          fullWidth
          value={cardName}
          onChange={(e) => setCardName(e.target.value)}
        />
        <TextField
          label="Card Number"
          placeholder="4242 4242 4242 4242"
          fullWidth
          value={cardNumber}
          onChange={(e) => setCardNumber(e.target.value)}
        />
        <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField
            label="Expiry (MM/YY)"
            placeholder="12/28"
            fullWidth
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
          />
          <TextField
            label="CVC"
            placeholder="424"
            fullWidth
            value={cvc}
            onChange={(e) => setCvc(e.target.value)}
          />
        </Box>

        {formError && (
          <Typography variant="body2" color="error">
            {formError}
          </Typography>
        )}

        <Divider sx={{ my: 0.5 }} />

        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={payMutation.isPending}
          startIcon={<LockIcon />}
          sx={{ py: 1.4, borderRadius: '12px', fontWeight: 700 }}
        >
          {payMutation.isPending ? 'Processing Payment...' : `Pay ${priceLabel}`}
        </Button>

        <Button component={Link} href={`/activities/${order.activityId}`} variant="text" size="small">
          Cancel and return to event
        </Button>
      </Box>
    </Paper>
  );
}

export default function DemoCheckoutPage() {
  return (
    <Suspense fallback={null}>
      <DemoCheckoutContent />
    </Suspense>
  );
}

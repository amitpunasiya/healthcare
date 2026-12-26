import React, { useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Button, Modal, useToast } from '../ui';
import { colors, fontSize, radius, spacing } from '../../theme/tokens';
import { ShieldCheck, CheckCircle2, AlertCircle, Lock, Banknote, QrCode } from 'lucide-react';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, any>) => {
      open: () => void;
      on: (event: string, cb: (resp: any) => void) => void;
    };
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout script.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Check your internet connection or ad blocker.'));
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

interface RazorpayCheckoutModalProps {
  bookingId: string;
  bookingNumber: string;
  totalAmount: number;
  onSuccess: (payment: any) => void;
  onClose: () => void;
}

export const RazorpayCheckoutModal: React.FC<RazorpayCheckoutModalProps> = ({
  bookingId,
  bookingNumber,
  totalAmount,
  onSuccess,
  onClose,
}) => {
  const { user } = useAuth();
  const toast = useToast();
  const [paymentMode, setPaymentMode] = useState<'ONLINE' | 'CASH'>('ONLINE');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [successMsg, setSuccessMsg] = useState('Payment Verified & Paid!');

  const handleInitiateOnlinePayment = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const [, orderRes] = await Promise.all([
        loadRazorpayCheckoutScript(),
        api.post('/payments/create-order', { bookingId }),
      ]);

      if (!orderRes.data?.success) {
        setErrorMsg(orderRes.data?.message || 'Failed to create payment order.');
        setLoading(false);
        return;
      }

      const order = orderRes.data.order || {};
      const orderId = String(order.id || orderRes.data.payment?.gatewayOrderId || '').trim();
      const keyId = String(order.keyId || '').trim();

      if (!orderId || !keyId || !window.Razorpay) {
        setErrorMsg('Razorpay gateway is not configured on the server (missing Key ID or Order ID).');
        setLoading(false);
        return;
      }

      const cleanContact = String(user?.phone || '').replace(/\D/g, '').slice(-10);

      const rzp = new window.Razorpay({
        key: keyId,
        amount: order.amount || Math.round(totalAmount * 100),
        currency: order.currency || 'INR',
        name: 'Vitlojas Healthcare',
        description: `Payment for Booking #${bookingNumber}`,
        order_id: orderId,
        prefill: {
          name: user?.fullName || '',
          email: user?.email || '',
          contact: cleanContact.length === 10 ? `+91${cleanContact}` : '',
        },
        notes: {
          bookingId,
          bookingNumber,
        },
        theme: { color: '#0369a1' },
        handler: async (rzpResponse: any) => {
          try {
            const verifyRes = await api.post('/payments/verify', {
              bookingId,
              razorpay_order_id: rzpResponse.razorpay_order_id,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
            });

            if (verifyRes.data?.success) {
              setSuccessMsg('Online Payment Verified & Completed!');
              setPaymentSuccess(true);
              toast.success('Payment completed successfully.');
              setTimeout(() => {
                onSuccess(verifyRes.data.payment);
              }, 1200);
            } else {
              const msg = verifyRes.data?.message || 'Payment verification failed.';
              setErrorMsg(msg);
              toast.error(msg);
            }
          } catch (verifyErr: any) {
            const msg = verifyErr?.response?.data?.message || 'Payment verification failed. Contact support if money was debited.';
            setErrorMsg(msg);
            toast.error(msg);
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
      });

      rzp.on('payment.failed', (failResp: any) => {
        const msg = failResp?.error?.description || 'Payment failed at Razorpay. Please try again.';
        setErrorMsg(msg);
        toast.error(msg);
        setLoading(false);
      });

      rzp.open();
    } catch (err: any) {
      console.error('Payment checkout error', err);
      const msg = err?.response?.data?.message || err?.message || 'Payment processing error. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
      setLoading(false);
    }
  };

  const handleRecordCashPayment = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await api.post('/payments/cash-payment', { bookingId });
      if (res.data.success) {
        setSuccessMsg('Cash Payment Confirmed Directly to Provider!');
        setPaymentSuccess(true);
        toast.success('Cash payment logged.');
        setTimeout(() => {
          onSuccess(res.data.payment);
        }, 1200);
      } else {
        setErrorMsg(res.data.message || 'Cash payment recording failed.');
      }
    } catch (err: any) {
      console.error('Cash payment error', err);
      setErrorMsg(err.response?.data?.message || 'Failed to record cash payment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={() => !loading && onClose()}
      closeOnBackdrop={!loading}
      title="Service Payment Options"
      description={`Booking Reference: #${bookingNumber}`}
      size="sm"
    >
      {errorMsg ? (
        <div
          role="alert"
          style={{
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            padding: `${spacing[3]} ${spacing[4]}`,
            borderRadius: radius.sm,
            marginBottom: spacing[4],
            fontSize: fontSize.sm,
            color: colors.dangerText,
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
          }}
        >
          <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {paymentSuccess ? (
        <div style={{ textAlign: 'center', padding: `${spacing[6]} 0` }}>
          <CheckCircle2 size={48} strokeWidth={2} color={colors.success} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
          <h3 style={{ fontSize: fontSize.lg, fontWeight: 700, color: colors.successText, margin: 0 }}>{successMsg}</h3>
          <p style={{ fontSize: fontSize.sm, color: colors.textMuted, marginTop: spacing[1] }}>
            Updating status ledger...
          </p>
        </div>
      ) : (
        <div>
          {/* Payment Method Tabs */}
          <div className="vit-grid--2" style={{ gap: spacing[2], marginBottom: spacing[4] }} role="radiogroup" aria-label="Payment method">
            <button
              type="button"
              role="radio"
              aria-checked={paymentMode === 'ONLINE'}
              onClick={() => setPaymentMode('ONLINE')}
              style={{
                minHeight: '46px',
                padding: spacing[3],
                borderRadius: radius.sm,
                border: paymentMode === 'ONLINE' ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                backgroundColor: paymentMode === 'ONLINE' ? colors.primaryLight : colors.surface,
                fontWeight: 700,
                fontSize: fontSize.sm,
                color: paymentMode === 'ONLINE' ? colors.primary : colors.textSecondary,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing[2],
              }}
            >
              <QrCode size={16} strokeWidth={2} aria-hidden="true" /> Pay Online (UPI / Card)
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={paymentMode === 'CASH'}
              onClick={() => setPaymentMode('CASH')}
              style={{
                minHeight: '46px',
                padding: spacing[3],
                borderRadius: radius.sm,
                border: paymentMode === 'CASH' ? `2px solid ${colors.success}` : `1px solid ${colors.border}`,
                backgroundColor: paymentMode === 'CASH' ? colors.successBg : colors.surface,
                fontWeight: 700,
                fontSize: fontSize.sm,
                color: paymentMode === 'CASH' ? colors.successText : colors.textSecondary,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing[2],
              }}
            >
              <Banknote size={16} strokeWidth={2} aria-hidden="true" /> Cash / Direct QR
            </button>
          </div>

          <div
            style={{
              backgroundColor: colors.surfaceSubtle,
              border: `1px solid ${colors.border}`,
              padding: spacing[4],
              borderRadius: radius.md,
              marginBottom: spacing[4],
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[2], fontSize: fontSize.sm }}>
              <span style={{ color: colors.textMuted }}>Total Service Amount:</span>
              <span style={{ fontWeight: 800, fontSize: fontSize.xl, color: colors.primary }}>₹{totalAmount}</span>
            </div>

            {paymentMode === 'ONLINE' ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing[2],
                  fontSize: fontSize.xs,
                  color: colors.successText,
                  backgroundColor: colors.successBg,
                  padding: `${spacing[2]} ${spacing[3]}`,
                  borderRadius: radius.xs,
                }}
              >
                <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
                <span>Razorpay Gateway verification (UPI, cards, netbanking)</span>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing[2],
                  fontSize: fontSize.xs,
                  color: colors.warningText,
                  backgroundColor: colors.warningBg,
                  padding: `${spacing[2]} ${spacing[3]}`,
                  borderRadius: radius.xs,
                }}
              >
                <Banknote size={14} strokeWidth={2} aria-hidden="true" />
                <span>Pay ₹{totalAmount} directly in cash or via provider&apos;s QR code.</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
            {paymentMode === 'ONLINE' ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                loading={loading}
                loadingText="Processing Online Payment..."
                leftIcon={<Lock size={18} strokeWidth={2} />}
                onClick={() => void handleInitiateOnlinePayment()}
              >
                Pay ₹{totalAmount} Online
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                loading={loading}
                loadingText="Logging Cash Payment..."
                leftIcon={<Banknote size={18} strokeWidth={2} />}
                onClick={() => void handleRecordCashPayment()}
              >
                Confirm Cash Paid (₹{totalAmount})
              </Button>
            )}

            <Button variant="secondary" fullWidth disabled={loading} onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};

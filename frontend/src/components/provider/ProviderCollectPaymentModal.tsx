import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Copy, Landmark, QrCode } from 'lucide-react';
import api from '../../api/client';
import { Badge, Button, Card, Modal, useToast } from '../ui';
import * as tokens from '../../theme/tokens';

type PayTab = 'CASH' | 'QR' | 'BANK';

interface ProviderCollectPaymentModalProps {
  open: boolean;
  booking: any | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ProviderCollectPaymentModal: React.FC<ProviderCollectPaymentModalProps> = ({
  open,
  booking,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();
  const [tab, setTab] = useState<PayTab>('CASH');
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [loadingInit, setLoadingInit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [upiInfo, setUpiInfo] = useState<{
    upiId: string;
    merchantName: string;
    amount: number;
    upiUri: string;
    reference: string;
  } | null>(null);
  const [bankInfo, setBankInfo] = useState<{
    accountName: string;
    accountNumber: string;
    ifscCode: string;
    bankName: string;
    reference: string;
    amount: number;
  } | null>(null);

  const bookingId = booking?._id || booking?.id || '';
  const totalAmount = Number(booking?.pricing?.totalAmount ?? booking?.totalAmount ?? 0);

  useEffect(() => {
    if (!open || !bookingId) return;
    setTab('CASH');
    setCashConfirmed(false);
    setUtrInput('');
    setErrorMsg('');
    setPaymentId(null);
    setUpiInfo(null);
    setBankInfo(null);
  }, [open, bookingId]);

  useEffect(() => {
    if (!open || !bookingId || tab === 'CASH' || upiInfo) return;
    let cancelled = false;
    setLoadingInit(true);
    setErrorMsg('');
    api
      .post('/payments/upi/initiate', { bookingId, allowPrepay: true })
      .then((res) => {
        if (cancelled) return;
        setPaymentId(res.data?.payment?.id || null);
        setUpiInfo(res.data?.upi || null);
        setBankInfo(res.data?.bank || null);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setErrorMsg(err?.response?.data?.message || 'Unable to generate payment details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInit(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, bookingId, tab, upiInfo]);

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).then(
      () => toast.success(`${label} copied`),
      () => toast.error('Could not copy')
    );
  };

  const handleAcceptCash = async () => {
    if (!cashConfirmed) {
      setErrorMsg('Please confirm that you received the cash amount from the patient.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const completeRes = await api.patch(`/bookings/${bookingId}/complete`, {
        paymentMethod: 'CASH',
        cashCollected: true,
      });
      await api.post('/payments/cash', { bookingId }).catch(() => {});
      if (completeRes.data?.success) {
        toast.success('Cash payment accepted and service marked as completed.');
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to record cash payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOnlineRef = async () => {
    const cleanUtr = utrInput.trim().toUpperCase();
    if (!/^[A-Z0-9]{8,22}$/.test(cleanUtr)) {
      setErrorMsg('Enter a valid UTR / Transaction Reference Number (8–22 alphanumeric characters).');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      let targetPayId = paymentId;
      if (!targetPayId) {
        const initRes = await api.post('/payments/upi/initiate', { bookingId, allowPrepay: true });
        targetPayId = initRes.data?.payment?.id || null;
      }
      await api.post('/payments/upi/submit-utr', {
        paymentId: targetPayId,
        bookingId,
        utrNumber: cleanUtr,
        paymentMethod: tab === 'BANK' ? 'BANK_TRANSFER' : 'UPI',
      });
      await api.patch(`/bookings/${bookingId}/complete`, {
        paymentMethod: tab === 'BANK' ? 'BANK_TRANSFER' : 'UPI',
        utrNumber: cleanUtr,
      });
      toast.success('Payment reference submitted! Status: Verification pending by Admin.');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to submit payment reference.');
    } finally {
      setSubmitting(false);
    }
  };

  const qrImgUrl = upiInfo?.upiUri
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiInfo.upiUri)}`
    : '';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Accept Payment & Complete"
      description={
        booking
          ? `Order #${booking.bookingNumber} • Show Cash, UPI QR, or Bank details to the patient before completing.`
          : ''
      }
      size="md"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
        <Card padding="sm" style={{ backgroundColor: tokens.colors.successBg, borderColor: tokens.colors.successBorder }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="vit-eyebrow" style={{ color: tokens.colors.successText }}>Exact Payable Amount</div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary }}>
                Calculated securely by server
              </div>
            </div>
            <div style={{ fontSize: tokens.fontSize['2xl'], fontWeight: 800, color: tokens.colors.successText }}>
              ₹{totalAmount}
            </div>
          </div>
        </Card>

        {/* 3 Method Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: tokens.spacing[2] }}>
          {([
            { id: 'CASH' as PayTab, label: 'Cash', icon: <Banknote size={16} aria-hidden="true" /> },
            { id: 'QR' as PayTab, label: 'UPI QR', icon: <QrCode size={16} aria-hidden="true" /> },
            { id: 'BANK' as PayTab, label: 'Bank', icon: <Landmark size={16} aria-hidden="true" /> },
          ]).map((opt) => (
            <Button
              key={opt.id}
              type="button"
              variant={tab === opt.id ? 'primary' : 'secondary'}
              size="sm"
              leftIcon={opt.icon}
              onClick={() => {
                setTab(opt.id);
                setErrorMsg('');
              }}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        {/* CASH */}
        {tab === 'CASH' && (
          <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
            <p style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.sm, color: tokens.colors.text }}>
              Collect <strong>₹{totalAmount}</strong> in cash from the patient. The Vitlojas platform fee will be added to your dues ledger.
            </p>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: tokens.spacing[2],
                fontSize: tokens.fontSize.sm,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={cashConfirmed}
                onChange={(e) => setCashConfirmed(e.target.checked)}
                style={{ marginTop: '3px', width: '18px', height: '18px' }}
              />
              <span>I confirm I have received ₹{totalAmount} cash from the patient.</span>
            </label>
          </Card>
        )}

        {/* UPI QR */}
        {tab === 'QR' && (
          <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle, textAlign: 'center' }}>
            {loadingInit ? (
              <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>Generating dynamic UPI QR...</p>
            ) : upiInfo ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacing[3] }}>
                <Badge variant="info">Show QR to Patient to Scan &amp; Pay</Badge>
                <img
                  src={qrImgUrl}
                  alt={`UPI QR for ₹${upiInfo.amount}`}
                  width={200}
                  height={200}
                  style={{ border: `1px solid ${tokens.colors.border}`, background: '#fff', padding: '8px' }}
                />
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary }}>
                  <strong>UPI ID:</strong> {upiInfo.upiId}{' '}
                  <button
                    type="button"
                    onClick={() => copyText(upiInfo.upiId, 'UPI ID')}
                    style={{ border: 'none', background: 'transparent', color: tokens.colors.primary, cursor: 'pointer', fontWeight: 700 }}
                  >
                    <Copy size={12} aria-hidden="true" /> Copy
                  </button>
                </div>
                <div style={{ width: '100%', textAlign: 'left' }}>
                  <label htmlFor="provider-utr-qr" style={{ display: 'block', fontSize: tokens.fontSize.xs, fontWeight: 700, marginBottom: '4px' }}>
                    Patient&apos;s UTR / UPI Reference Number *
                  </label>
                  <input
                    id="provider-utr-qr"
                    type="text"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    placeholder="e.g. 400219384756"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: `1px solid ${tokens.colors.borderStrong}`,
                      fontSize: tokens.fontSize.sm,
                    }}
                  />
                  <div style={{ fontSize: '11px', color: tokens.colors.textMuted, marginTop: '4px' }}>
                    Status stays <strong>Verification pending</strong> until Admin confirms bank statement receipt.
                  </div>
                </div>
              </div>
            ) : null}
          </Card>
        )}

        {/* BANK TRANSFER */}
        {tab === 'BANK' && (
          <Card padding="md" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
            {loadingInit ? (
              <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>Loading bank details...</p>
            ) : bankInfo ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm }}>
                <Badge variant="info">Share Bank Details with Patient</Badge>
                <div><strong>Account Name:</strong> {bankInfo.accountName}</div>
                <div><strong>Account Number:</strong> {bankInfo.accountNumber}</div>
                <div><strong>IFSC Code:</strong> {bankInfo.ifscCode}</div>
                <div><strong>Bank:</strong> {bankInfo.bankName}</div>
                <div><strong>Reference Note:</strong> {bankInfo.reference}</div>
                <div style={{ marginTop: tokens.spacing[2] }}>
                  <label htmlFor="provider-utr-bank" style={{ display: 'block', fontSize: tokens.fontSize.xs, fontWeight: 700, marginBottom: '4px' }}>
                    IMPS / NEFT / UPI UTR Reference Number *
                  </label>
                  <input
                    id="provider-utr-bank"
                    type="text"
                    value={utrInput}
                    onChange={(e) => setUtrInput(e.target.value)}
                    placeholder="Enter 8–22 character reference"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: `1px solid ${tokens.colors.borderStrong}`,
                      fontSize: tokens.fontSize.sm,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </Card>
        )}

        {errorMsg ? (
          <div style={{ color: tokens.colors.dangerText, backgroundColor: tokens.colors.dangerBg, border: `1px solid ${tokens.colors.dangerBorder}`, padding: tokens.spacing[2], fontSize: tokens.fontSize.xs, fontWeight: 600 }}>
            {errorMsg}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: tokens.spacing[2], justifyContent: 'flex-end' }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          {tab === 'CASH' ? (
            <Button
              type="button"
              variant="primary"
              style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
              loading={submitting}
              onClick={handleAcceptCash}
              leftIcon={<CheckCircle2 size={16} aria-hidden="true" />}
            >
              Accept Cash &amp; Complete
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              onClick={handleSubmitOnlineRef}
              leftIcon={<CheckCircle2 size={16} aria-hidden="true" />}
            >
              Submit Reference &amp; Finish
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

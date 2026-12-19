import QRCode from 'qrcode';

export const OFFICIAL_CLUB_QR_IMAGE =
  '/assets/aistudio/WhatsApp_Image_2026-12-14_at_21.13.54_62c3342f.jpeg';

export interface UpiPaymentUriParams {
  upiId: string;
  payeeName: string;
  amountInr?: number;
  note?: string;
}

export function buildUpiPaymentUri({
  upiId,
  payeeName,
  amountInr,
  note,
}: UpiPaymentUriParams): string {
  const params = new URLSearchParams();
  params.set('pa', upiId.trim());
  params.set('pn', payeeName.trim().slice(0, 60) || 'Campus Striker');
  params.set('cu', 'INR');
  if (typeof amountInr === 'number' && amountInr > 0) {
    params.set('am', amountInr.toFixed(2));
  }
  if (note && note.trim()) {
    params.set('tn', note.trim().slice(0, 80));
  }
  return `upi://pay?${params.toString()}`;
}

export async function generateUpiQrDataUrl(upiUri: string): Promise<string> {
  return QRCode.toDataURL(upiUri, {
    width: 220,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111C18',
      light: '#FFFFFF',
    },
  });
}

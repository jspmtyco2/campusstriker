import { BLUEPRINT_LIMITS } from '../types/cricket';

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeDisplayName(raw: string | null | undefined, fallback = 'Campus Player'): string {
  const cleaned = (raw ?? '').trim().slice(0, BLUEPRINT_LIMITS.displayName.max);
  if (cleaned.length < BLUEPRINT_LIMITS.displayName.min) {
    return fallback;
  }
  return cleaned;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  const raw = `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return raw.slice(0, 48);
}

export function generateConfirmationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CS-${suffix}`;
}

export function normalizeIndianPhone(raw: string): string | null {
  const digitsOnly = raw.replace(/\D/g, '');
  let tenDigits = digitsOnly;
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    tenDigits = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    tenDigits = digitsOnly.slice(1);
  }
  if (!/^[6-9][0-9]{9}$/.test(tenDigits)) {
    return null;
  }
  return `+91${tenDigits}`;
}

export function formatIndianPhoneDisplay(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '').slice(-10);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

export function generatePaymentReference(method: string): string {
  const tag =
    method === 'Pay at Check-in / At Ground'
      ? 'CHK'
      : method === 'UPI'
        ? 'UPI'
        : method === 'Razorpay'
          ? 'RZP'
          : method === 'Cash'
            ? 'CSH'
            : method === 'Card'
              ? 'CRD'
              : 'WLT';
  const num = Math.floor(100000 + Math.random() * 900000).toString();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  return `PAY-${tag}-${num}-${suffix}`;
}

export function formatMatchDate(isoDate: string): string {
  if (!BLUEPRINT_LIMITS.dateRegex.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCurrency(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

import { FOUNDER_NAME } from './firebase';
import { formatCurrency, formatIndianPhoneDisplay, formatMatchDate } from './validation';
import type { MatchBooking } from '../types/cricket';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function downloadBookingReceipt(booking: MatchBooking): void {
  const width = 900;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Outer cool chalk background
  ctx.fillStyle = '#F7F8F6';
  ctx.fillRect(0, 0, width, height);

  // Main receipt card
  drawRoundedRect(ctx, 40, 40, width - 80, height - 80, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E3E7E4';
  ctx.stroke();

  // Header pavilion charcoal band
  drawRoundedRect(ctx, 40, 40, width - 80, 220, 28);
  ctx.fillStyle = '#111C18';
  ctx.fill();
  // Square off bottom corners of header band
  ctx.fillRect(40, 220, width - 80, 40);

  // Brand + title
  ctx.fillStyle = '#8FE3B5';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('OFFICIAL MATCH PASS & PAYMENT RECEIPT', 88, 102);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Barlow Condensed", system-ui, sans-serif';
  ctx.fillText('CAMPUS STRIKER', 88, 166);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Founder: ${FOUNDER_NAME}  ·  Cricket Community`, 88, 210);

  // Check-in code highlight box on right side of header
  drawRoundedRect(ctx, 580, 88, 232, 118, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '500 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CHECK-IN CODE', 606, 122);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.fillText(booking.confirmationCode, 606, 174);

  // Player Name banner
  drawRoundedRect(ctx, 88, 296, width - 176, 112, 18);
  ctx.fillStyle = '#ECFDF3';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ABEFC6';
  ctx.stroke();

  ctx.fillStyle = '#067647';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('PLAYER NAME', 118, 334);

  ctx.fillStyle = '#111C18';
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(booking.playerName, 118, 382);

  ctx.fillStyle = '#067647';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(booking.playingRole, width - 118, 366);
  ctx.textAlign = 'left';

  // Details table rows
  const rows: [string, string][] = [
    ['Mobile Number', formatIndianPhoneDisplay(booking.playerPhone) || 'Not Provided'],
    ['Match Fixture', booking.matchTitle],
    ['Format', booking.format],
    ['Date & Time', `${formatMatchDate(booking.matchDate)}  ·  ${booking.startTime}`],
    ['Venue', booking.venue],
    ['Payment Option', 'Pay at Check-in / At Ground'],
    [
      'Booking Status',
      booking.status === 'pending'
        ? 'Pending Admin Approval'
        : booking.status.charAt(0).toUpperCase() + booking.status.slice(1),
    ],
  ];

  let y = 468;
  rows.forEach(([label, value], idx) => {
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(88, y - 34);
      ctx.lineTo(width - 88, y - 34);
      ctx.strokeStyle = '#E3E7E4';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = '#52605A';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, 88, y);

    ctx.fillStyle = '#111C18';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    const clipped = value.length > 44 ? `${value.slice(0, 41)}...` : value;
    ctx.fillText(clipped, width - 88, y);
    ctx.textAlign = 'left';

    y += 58;
  });

  // Total Paid summary box
  drawRoundedRect(ctx, 88, 868, width - 176, 94, 18);
  ctx.fillStyle = '#F7F8F6';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#D4DCD7';
  ctx.stroke();

  ctx.fillStyle = '#111C18';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    booking.paymentStatus === 'refunded'
      ? 'SLOT CANCELLED / RELEASED'
      : booking.paymentStatus === 'paid'
        ? 'TOTAL PAID AT GROUND'
        : 'PAY AT CHECK-IN / GROUND',
    118,
    924
  );

  ctx.fillStyle = '#0E5A3B';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${formatCurrency(booking.feeAmount)} INR`, width - 118, 926);
  ctx.textAlign = 'left';

  // Footer note
  ctx.fillStyle = '#52605A';
  ctx.font = '400 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Present this match pass at the ground before toss. Pune (Hadapsar, Katraj) · Rajasthan (Pali, Jaipur, Udaipur)',
    width / 2,
    1006
  );

  const safePlayer = booking.playerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  const fileName = `CampusStriker-Receipt-${safePlayer || 'player'}-${booking.confirmationCode}.png`;

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

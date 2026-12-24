import QRCode from 'qrcode';

export const PUBLIC_SITE_URL = 'https://campusstriker.vercel.app';
const CLUB_LOGO_PATH = '/assets/aistudio/Campus_Strikers_Cricket_Club_Emblem_ca8c970b.png';

export async function generateWebsiteQrDataUrl(url: string = PUBLIC_SITE_URL): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 1024,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#081526',
      light: '#FFFFFF',
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}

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

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadPlainQrPng(url: string = PUBLIC_SITE_URL): Promise<void> {
  const dataUrl = await generateWebsiteQrDataUrl(url);
  triggerDownload(dataUrl, 'campus-striker-qr.png');
}

export async function downloadShareQrPoster(url: string = PUBLIC_SITE_URL): Promise<void> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Deep Stadium Navy Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0B1C34');
  bg.addColorStop(0.5, '#0F2542');
  bg.addColorStop(1, '#081424');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle Saffron-Orange & Royal-Blue Floodlight Glow
  const glowLeft = ctx.createRadialGradient(140, 120, 40, 140, 120, 520);
  glowLeft.addColorStop(0, 'rgba(249, 115, 22, 0.24)');
  glowLeft.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, W, H);

  const glowRight = ctx.createRadialGradient(940, 220, 40, 940, 220, 560);
  glowRight.addColorStop(0, 'rgba(37, 99, 235, 0.28)');
  glowRight.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, W, H);

  // Subtle Outer Border Frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 40);
  ctx.stroke();

  // Top Accent Stripe
  const bar = ctx.createLinearGradient(240, 0, W - 240, 0);
  bar.addColorStop(0, '#F97316');
  bar.addColorStop(1, '#FDBA74');
  ctx.fillStyle = bar;
  drawRoundedRect(ctx, 340, 96, 400, 8, 4);
  ctx.fill();

  // Emblem Logo
  try {
    const logo = await loadImage(CLUB_LOGO_PATH);
    ctx.drawImage(logo, (W - 190) / 2, 132, 190, 190);
  } catch {
    // Continue rendering poster cleanly if logo fails to load
  }

  // Brand Title & Subtitle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 84px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText('CAMPUS STRIKER', W / 2, 396);

  ctx.fillStyle = '#FDBA74';
  ctx.font = '600 28px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCAN TO BOOK MATCHES & CRICKET SERVICES', W / 2, 446);

  // White QR Container Card
  const cardSize = 560;
  const cardX = (W - cardSize) / 2;
  const cardY = 492;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardSize, cardSize, 36);
  ctx.fill();

  // High-res Scannable QR Code
  const qrDataUrl = await generateWebsiteQrDataUrl(url);
  const qrImg = await loadImage(qrDataUrl);
  const qrPad = 42;
  ctx.drawImage(qrImg, cardX + qrPad, cardY + qrPad, cardSize - qrPad * 2, cardSize - qrPad * 2);

  // Website Domain Display
  const cleanHost = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 38px "JetBrains Mono", "Courier New", monospace';
  ctx.fillText(cleanHost, W / 2, 1138);

  // Details Footer Line
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 24px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Turf Tournaments · Net Practice · Training · Pay at Ground', W / 2, 1192);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Leather Ball · Tennis Ball · Turf Cricket', W / 2, 1238);

  triggerDownload(canvas.toDataURL('image/png'), 'campus-striker-share-qr.png');
}

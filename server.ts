import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase projectId for server-side ID token verification
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
  firebaseProjectId = typeof raw.projectId === 'string' ? raw.projectId : '';
} catch {
  firebaseProjectId = '';
}

// Cache Google public certs for Firebase Auth JWT verification
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase signing certificates');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  certCache = { certs, expiresAt: now + ttlMs };
  return certs;
}

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!firebaseProjectId) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      phone_number?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || payload.sub.length > 128) return null;
    if (payload.aud !== firebaseProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (!payload.email_verified && !payload.phone_number) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBuf = base64UrlToBuffer(parts[2]);
    if (!verifier.verify(cert, sigBuf)) return null;

    return { uid: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
}

async function requirePlayerOrGuestAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    const verified = await verifyFirebaseIdToken(token);
    if (verified) {
      req.authUser = verified;
      next();
      return;
    }
  }

  const body = req.body as { guestUid?: unknown } | undefined;
  const guestUid = typeof body?.guestUid === 'string' ? body.guestUid.trim() : '';
  if (/^guest_[a-zA-Z0-9_-]{8,64}$/.test(guestUid)) {
    req.authUser = { uid: guestUid };
    next();
    return;
  }

  res.status(401).json({ error: 'Invalid player session for online payments. Please retry.' });
}

// Track server-created Razorpay orders so verification ensures ownership & match binding
const issuedOrders = new Map<
  string,
  { uid: string; matchId: string; amountPaise: number; createdAt: number }
>();

function pruneIssuedOrders() {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, rec] of issuedOrders.entries()) {
    if (rec.createdAt < cutoff) issuedOrders.delete(id);
  }
}

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret || keyId.includes('MY_RAZORPAY') || keySecret.includes('MY_RAZORPAY')) {
    return null;
  }
  return { keyId, keySecret };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  // Public payment gateway availability (exposes ONLY publishable keyId, never secret)
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    res.json({
      razorpayEnabled: Boolean(creds),
      razorpayKeyId: creds ? creds.keyId : null,
      currency: 'INR',
    });
  });

  // Create a genuine Razorpay INR order server-side
  app.post('/api/payments/razorpay/order', requirePlayerOrGuestAuth, async (req: AuthedRequest, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        error:
          'Razorpay gateway is not configured yet. Ask Club Admin to add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets, or pay using Direct UPI QR.',
      });
      return;
    }

    const body = req.body as { amountInr?: unknown; matchId?: unknown; matchTitle?: unknown };
    const amountInr = typeof body.amountInr === 'number' ? Math.round(body.amountInr) : NaN;
    const matchId = typeof body.matchId === 'string' ? body.matchId.trim() : '';
    const matchTitle = typeof body.matchTitle === 'string' ? body.matchTitle.trim().slice(0, 80) : '';

    if (!Number.isFinite(amountInr) || amountInr < 1 || amountInr > 50000) {
      res.status(400).json({ error: 'Invalid INR match fee amount (must be ₹1 to ₹50,000).' });
      return;
    }
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(matchId)) {
      res.status(400).json({ error: 'Invalid match identifier.' });
      return;
    }

    const amountPaise = amountInr * 100;
    const receipt = `cs_${Date.now().toString(36)}_${matchId.slice(0, 14)}`.slice(0, 40);

    try {
      const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            matchId,
            matchTitle,
            playerUid: req.authUser?.uid ?? '',
          },
        }),
      });

      const rzpJson = (await rzpRes.json()) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !rzpJson.id) {
        res.status(502).json({
          error: rzpJson.error?.description || 'Unable to create Razorpay order right now.',
        });
        return;
      }

      pruneIssuedOrders();
      issuedOrders.set(rzpJson.id, {
        uid: req.authUser!.uid,
        matchId,
        amountPaise,
        createdAt: Date.now(),
      });

      res.json({
        orderId: rzpJson.id,
        amountPaise: rzpJson.amount ?? amountPaise,
        currency: rzpJson.currency ?? 'INR',
        keyId: creds.keyId,
      });
    } catch {
      res.status(502).json({ error: 'Network error while reaching Razorpay gateway.' });
    }
  });

  // Cryptographically verify Razorpay payment signature (HMAC-SHA256)
  app.post('/api/payments/razorpay/verify', requirePlayerOrGuestAuth, (req: AuthedRequest, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({ error: 'Razorpay gateway is not configured.' });
      return;
    }

    const body = req.body as {
      razorpay_order_id?: unknown;
      razorpay_payment_id?: unknown;
      razorpay_signature?: unknown;
      matchId?: unknown;
    };

    const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const paymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const signature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
    const matchId = typeof body.matchId === 'string' ? body.matchId.trim() : '';

    if (
      !/^[a-zA-Z0-9_]{6,64}$/.test(orderId) ||
      !/^[a-zA-Z0-9_]{6,64}$/.test(paymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(signature)
    ) {
      res.status(400).json({ error: 'Malformed Razorpay verification payload.' });
      return;
    }

    const issued = issuedOrders.get(orderId);
    if (!issued || issued.uid !== req.authUser!.uid || (matchId && issued.matchId !== matchId)) {
      res.status(403).json({ error: 'Order ownership verification failed.' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const providedBuf = Buffer.from(signature, 'hex');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    issuedOrders.delete(orderId);
    const safePaymentRef = `RZP-${paymentId}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    res.json({ verified: true, paymentReference: safePaymentRef });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Striker server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

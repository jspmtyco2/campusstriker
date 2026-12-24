import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, QrCode, Share2 } from 'lucide-react';
import {
  downloadPlainQrPng,
  downloadShareQrPoster,
  generateWebsiteQrDataUrl,
  PUBLIC_SITE_URL,
} from '../lib/shareQr';

interface ShareQrCardProps {
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

export const ShareQrCard: React.FC<ShareQrCardProps> = ({ compact = false, onNotify }) => {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState<'poster' | 'plain' | null>(null);

  useEffect(() => {
    let cancelled = false;
    void generateWebsiteQrDataUrl(PUBLIC_SITE_URL)
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(PUBLIC_SITE_URL);
      setCopied(true);
      onNotify?.('Website link copied! Ready to paste on WhatsApp or Instagram.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify?.(PUBLIC_SITE_URL);
    }
  };

  const handleDownloadPoster = async () => {
    setDownloading('poster');
    try {
      await downloadShareQrPoster(PUBLIC_SITE_URL);
      onNotify?.('Share QR Poster downloaded! Post it on WhatsApp Status or Instagram.');
    } catch {
      onNotify?.('Could not download QR poster. Please try again.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadPlain = async () => {
    setDownloading('plain');
    try {
      await downloadPlainQrPng(PUBLIC_SITE_URL);
      onNotify?.('Plain QR code PNG downloaded.');
    } catch {
      onNotify?.('Could not download QR code. Please try again.');
    } finally {
      setDownloading(null);
    }
  };

  const whatsappText = encodeURIComponent(
    `Join Campus Striker Cricket Club! Book matches, turf tournaments, net practice & training — Pay at Ground Check-in.\n\n${PUBLIC_SITE_URL}`
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: 'Campus Striker — Cricket Community & Match Booking',
        text: 'Book cricket matches, turf tournaments & net practice with Campus Striker!',
        url: PUBLIC_SITE_URL,
      });
    } catch {
      // User cancelled native share dialog
    }
  };

  return (
    <section
      className={`bg-white border border-[#E3E7E4] rounded-2xl ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      <div className="flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-8">
        {/* Crisp Scannable QR Preview */}
        <div className="shrink-0 flex flex-col items-center">
          <div className="w-48 h-48 sm:w-52 sm:h-52 rounded-2xl border-2 border-[#0B1C34] bg-white p-3 flex items-center justify-center shadow-xs">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt="QR code for Campus Striker website"
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-[#52605A] gap-2">
                <QrCode className="w-8 h-8" />
                <span className="text-xs">Generating QR...</span>
              </div>
            )}
          </div>
          <p className="mt-2 font-mono text-[11px] font-medium text-[#52605A] select-all">
            campusstriker.vercel.app
          </p>
        </div>

        {/* Share Controls */}
        <div className="flex-1 text-center md:text-left space-y-4">
          <div>
            <p className="text-xs font-medium text-[#0E5A3B]">
              WhatsApp &amp; Instagram Share QR
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111C18] tracking-tight mt-0.5">
              Scan &amp; Share Campus Striker
            </h2>
            <p className="mt-1.5 text-sm text-[#52605A] leading-relaxed max-w-xl">
              Download the ready-made stadium poster with our logo and scannable QR code to share
              directly on WhatsApp groups, WhatsApp Status, Instagram Stories, or print at the
              ground.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownloadPoster()}
              className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {downloading === 'poster' ? 'Creating Poster...' : 'Download Poster (WhatsApp / Insta)'}
            </button>

            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownloadPlain()}
              className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <QrCode className="w-4 h-4" />
              {downloading === 'plain' ? 'Saving...' : 'Download Plain QR'}
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              Share on WhatsApp
            </a>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-[#111C18] bg-white border border-[#D4DCD7] hover:border-[#111C18] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-[#0E5A3B]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Link Copied!' : 'Copy Link'}
            </button>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-[#111C18] bg-white border border-[#D4DCD7] hover:border-[#111C18] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                Share App
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

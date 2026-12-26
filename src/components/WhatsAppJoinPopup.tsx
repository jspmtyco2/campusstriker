import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { trackWhatsAppJoinClick } from '../lib/analytics';
import type { NavTab } from '../types/cricket';

export const WHATSAPP_GROUP_URL =
  'https://chat.whatsapp.com/KPZOdhamnzg9LfDhAvgkPf?s=cl&p=a&iam=2';

const INITIAL_DELAY_MS = 4000;
const REPEAT_DELAY_MS = 40000;
const TAB_SWITCH_COOLDOWN_MS = 20000;

interface WhatsAppJoinPopupProps {
  activeTab: NavTab;
  suppressed?: boolean;
}

const WhatsAppMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.004 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.256.59 4.46 1.71 6.404L3.2 28.8l6.582-1.726A12.74 12.74 0 0 0 16.004 28.8c7.068 0 12.796-5.73 12.796-12.8s-5.728-12.8-12.796-12.8Zm0 23.43a10.58 10.58 0 0 1-5.402-1.478l-.388-.23-3.906 1.024 1.042-3.808-.252-.392a10.61 10.61 0 0 1-1.63-5.746c0-5.862 4.77-10.63 10.636-10.63 5.86 0 10.626 4.768 10.626 10.63 0 5.864-4.766 10.63-10.626 10.63Zm5.83-7.958c-.32-.16-1.89-.932-2.182-1.038-.292-.106-.504-.16-.716.16-.212.32-.824 1.038-1.01 1.25-.186.212-.372.24-.692.08-.32-.16-1.35-.498-2.572-1.586-.95-.848-1.592-1.896-1.778-2.216-.186-.32-.02-.492.14-.652.144-.144.32-.372.48-.558.16-.186.212-.32.32-.532.106-.212.054-.398-.026-.558-.08-.16-.716-1.726-.982-2.364-.258-.622-.522-.538-.716-.548-.186-.01-.398-.012-.61-.012-.212 0-.558.08-.85.398-.292.32-1.116 1.09-1.116 2.658 0 1.568 1.142 3.082 1.302 3.294.16.212 2.248 3.434 5.446 4.814.762.328 1.356.524 1.818.672.764.242 1.46.208 2.01.126.612-.092 1.89-.772 2.156-1.518.266-.746.266-1.384.186-1.518-.08-.132-.292-.212-.612-.372Z" />
  </svg>
);

export const WhatsAppJoinPopup: React.FC<WhatsAppJoinPopupProps> = ({
  activeTab,
  suppressed = false,
}) => {
  const [open, setOpen] = useState(false);
  const lastDismissedAtRef = useRef<number>(0);
  const prevTabRef = useRef<NavTab>(activeTab);
  const timerRef = useRef<number | null>(null);

  // Schedule initial popup after visiting, and repeat after dismissal
  useEffect(() => {
    if (suppressed || open) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const delay = lastDismissedAtRef.current === 0 ? INITIAL_DELAY_MS : REPEAT_DELAY_MS;
    timerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, delay);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [suppressed, open]);

  // Also reopen cleanly when player switches tabs after cooldown
  useEffect(() => {
    if (prevTabRef.current === activeTab) return;
    prevTabRef.current = activeTab;
    if (suppressed || open) return;
    if (
      lastDismissedAtRef.current > 0 &&
      Date.now() - lastDismissedAtRef.current >= TAB_SWITCH_COOLDOWN_MS
    ) {
      setOpen(true);
    }
  }, [activeTab, suppressed, open]);

  const handleClose = () => {
    lastDismissedAtRef.current = Date.now();
    setOpen(false);
  };

  if (suppressed) return null;

  return (
    <>
      {/* Floating WhatsApp Group Shortcut when popup is minimized */}
      {!open && (
        <a
          href={WHATSAPP_GROUP_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void trackWhatsAppJoinClick(false)}
          aria-label="Join Campus Striker WhatsApp Group"
          className="fixed bottom-20 md:bottom-6 left-4 z-30 min-h-[44px] px-4 py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shadow-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <WhatsAppMark className="w-4 h-4 shrink-0" />
          <span>Join WhatsApp</span>
        </a>
      )}

      {/* Repeating Join Our WhatsApp Group Popup */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081526]/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-popup-title"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl border border-[#E3E7E4] shadow-2xl overflow-hidden">
            <div className="bg-[#081526] px-6 py-5 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#25D366] text-white flex items-center justify-center shrink-0">
                  <WhatsAppMark className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#86EFAC]">
                    Campus Striker Community
                  </p>
                  <h2
                    id="wa-popup-title"
                    className="font-display text-2xl font-bold text-white tracking-tight leading-tight"
                  >
                    Join Our WhatsApp Group
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close WhatsApp group popup"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-sm text-[#32403A] leading-relaxed">
                Get instant match updates, <span className="font-semibold">Book a Nets</span>{' '}
                timings, tournament announcements, and team squad calls directly on WhatsApp.
              </p>

              <div className="space-y-2.5">
                <a
                  href={WHATSAPP_GROUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void trackWhatsAppJoinClick(false);
                    handleClose();
                  }}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <WhatsAppMark className="w-5 h-5 shrink-0" />
                  <span>Join Our WhatsApp Group</span>
                </a>

                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium text-[#52605A] hover:text-[#111C18] hover:bg-[#F1F4F2] transition-colors"
                >
                  Maybe Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

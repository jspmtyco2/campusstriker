import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth, type AuthPortal } from '../contexts/AuthContext';
import { FOUNDER_NAME } from '../lib/firebase';

interface AuthModalProps {
  open: boolean;
  initialPortal?: AuthPortal;
  initialMode?: 'signin' | 'signup';
  onClose: () => void;
  onSuccess: (portal: AuthPortal) => void;
}

const GoogleMark: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.69 4.34-5.27 4.34-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.2 14.69 3.3 12.17 3.3 7.22 3.3 3.2 7.32 3.2 12.27s4.02 8.97 8.97 8.97c5.18 0 8.62-3.64 8.62-8.77 0-.59-.07-1.04-.14-1.37z"
    />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const { signInAdminWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const parseAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in popup was closed before finishing. Please try again.';
    }
    if (raw.includes('auth/popup-blocked')) {
      return 'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    }
    if (raw.includes('auth/network-request-failed')) {
      return 'Network issue while connecting to Google. Please check your internet and try again.';
    }
    return raw;
  };

  const handleAdminGoogleSignIn = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await signInAdminWithGoogle();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Admin authorization failed.');
        return;
      }
      onSuccess('admin');
      onClose();
    } catch (err) {
      setErrorMsg(parseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C18]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E3E7E4] max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-[#D4DCD7] rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[#E3E7E4]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-12-13_at_20.18.30_e2bc1ced.jpeg"
              alt="Campus Strikers logo"
              className="w-10 h-10 rounded-full object-cover border border-[#D4DCD7] shrink-0"
            />
            <div>
              <p className="text-xs font-medium text-[#52605A]">
                Admin Operations Only · {FOUNDER_NAME}
              </p>
              <h2
                id="auth-modal-title"
                className="font-display text-3xl font-bold text-[#111C18] tracking-tight mt-0.5"
              >
                Admin Login
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin login modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#52605A] hover:text-[#111C18] hover:bg-[#F1F4F2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="rounded-xl bg-[#F7F8F6] border border-[#E3E7E4] p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0E5A3B] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#111C18]">
                Only Club Admin Signs In Here
              </p>
              <p className="text-xs text-[#52605A] mt-1 leading-relaxed">
                Players can browse matches, use all 5 cricket services, book slots, and download
                receipts freely without any sign-up, mobile number, or email ID. Sign in with the
                authorized Admin Google account to manage matches, service requests, and bookings.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF3F2] border border-[#FECDCA] px-4 py-3 text-xs text-[#B42318] leading-relaxed"
            >
              <span className="font-semibold">Notice: </span>
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleAdminGoogleSignIn}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold text-white bg-[#111C18] hover:bg-[#23352E] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 whitespace-nowrap"
          >
            <GoogleMark />
            <span>
              {submitting ? 'Verifying Admin Account...' : 'Sign In as Admin with Google'}
            </span>
          </button>

          <div className="flex items-start gap-2.5 pt-2 border-t border-[#E3E7E4] text-xs text-[#52605A]">
            <Lock className="w-4 h-4 text-[#0E5A3B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Services, fixtures, payment UPI configuration, and player request approvals are
              strictly managed by Campus Striker Admin.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

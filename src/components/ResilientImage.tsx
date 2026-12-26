import React, { useEffect, useState } from 'react';
import { IMAGE_ASSETS } from '../lib/starterData';
import type { MatchImageKey } from '../types/cricket';

const SAFE_CUSTOM_SRC_HTTPS = /^https:\/\/[^\s]+$/;
const SAFE_CUSTOM_SRC_DATA = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeCustomImageSrc(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  return SAFE_CUSTOM_SRC_HTTPS.test(trimmed) || SAFE_CUSTOM_SRC_DATA.test(trimmed);
}

interface ResilientImageProps {
  imageKey: MatchImageKey;
  customSrc?: string;
  className?: string;
  altOverride?: string;
  label?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  imageKey,
  customSrc,
  className = 'w-full h-full object-cover',
  altOverride,
  label,
}) => {
  const [customFailed, setCustomFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const asset = IMAGE_ASSETS[imageKey] ?? IMAGE_ASSETS.hero_cricket_turf;

  useEffect(() => {
    setCustomFailed(false);
    setFailed(false);
  }, [customSrc, imageKey]);

  const activeCustomSrc =
    customSrc && !customFailed && isSafeCustomImageSrc(customSrc) ? customSrc.trim() : null;

  if (failed && !activeCustomSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#111C18] via-[#0E5A3B] to-[#1A332A] text-white p-6 ${className}`}
        role="img"
        aria-label={altOverride ?? asset.alt}
      >
        <svg
          width="36"
          height="36"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="opacity-80 mb-2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M7.5 6.5c2 2.5 2 8.5 0 11" />
          <path d="M16.5 6.5c-2 2.5-2 8.5 0 11" />
        </svg>
        <span className="font-display text-lg font-semibold tracking-wide uppercase">
          {label ?? 'Campus Striker'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeCustomSrc ?? asset.src}
      alt={altOverride ?? (activeCustomSrc ? label ?? 'Campus Striker Match' : asset.alt)}
      referrerPolicy="no-referrer"
      onError={() => {
        if (activeCustomSrc) {
          setCustomFailed(true);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
};

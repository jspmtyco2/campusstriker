import type { MatchImageKey } from '../types/cricket';

export const IMAGE_ASSETS: Record<MatchImageKey, { src: string; alt: string }> = {
  hero_cricket_turf: {
    src: '/src/assets/images/hero_cricket_turf_1797256389515.jpg',
    alt: 'Campus Striker cricket turf pitch and timber pavilion at golden hour',
  },
  night_turf_match: {
    src: '/assets/aistudio/4097_d48d0567.webp',
    alt: 'Competitive cricket match wicket celebration with bowler jumping and umpire signalling out',
  },
  net_practice_session: {
    src: '/src/assets/images/net_practice_session_1797256390134.jpg',
    alt: 'Morning cricket net practice session with bowler on turf lane',
  },
  team_huddle_pavilion: {
    src: '/src/assets/images/campus_striker_huddle_1797257976341.jpg',
    alt: 'Campus Striker cricket squad in royal blue and gold jerseys with Campus Striker printed on the back during a team huddle',
  },
};

export interface ClubLocation {
  region: string;
  areas: string;
}

export const CLUB_LOCATIONS: ClubLocation[] = [
  {
    region: 'Pune',
    areas: 'Hadapsar, Katraj',
  },
  {
    region: 'Rajasthan',
    areas: 'Pali, Jaipur, Udaipur',
  },
];

// Legacy pre-seeded starter match IDs removed in favor of Admin-only match creation
export const LEGACY_STARTER_MATCH_IDS = new Set([
  'cs_pune_hadapsar_turf_t20',
  'cs_pune_katraj_leather_40',
  'cs_jaipur_tennis_box',
  'cs_udaipur_pali_nets',
  'cs_pune_rajasthan_cup',
]);

export function futureIsoDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

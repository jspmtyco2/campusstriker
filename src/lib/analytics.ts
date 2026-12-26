import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const STATS_DOC_REF = () => doc(db, 'clubStats', 'overview');
const SESSION_VISIT_KEY = 'cs_visit_tracked_v1';
const DEVICE_VISITOR_KEY = 'cs_visitor_seen_v1';

export interface SiteStatsSnapshot {
  totalViews: number;
  uniqueVisitors: number;
  matchesExplores: number;
  servicesExplores: number;
  whatsappJoins: number;
  updatedAt?: { seconds?: number };
}

export async function trackSiteVisit(isAdmin: boolean): Promise<void> {
  if (isAdmin) return;
  try {
    if (window.sessionStorage.getItem(SESSION_VISIT_KEY) === '1') {
      return;
    }
    const isNewVisitor = window.localStorage.getItem(DEVICE_VISITOR_KEY) !== '1';
    window.sessionStorage.setItem(SESSION_VISIT_KEY, '1');
    if (isNewVisitor) {
      window.localStorage.setItem(DEVICE_VISITOR_KEY, '1');
    }

    await setDoc(
      STATS_DOC_REF(),
      {
        totalViews: increment(1),
        uniqueVisitors: increment(isNewVisitor ? 1 : 0),
        matchesExplores: increment(0),
        servicesExplores: increment(0),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking analytics failure should never interrupt visitors
  }
}

export async function trackSectionExplore(
  section: 'matches' | 'services',
  isAdmin: boolean
): Promise<void> {
  if (isAdmin) return;
  const sessionKey = `cs_explore_${section}_v1`;
  try {
    if (window.sessionStorage.getItem(sessionKey) === '1') {
      return;
    }
    window.sessionStorage.setItem(sessionKey, '1');

    await setDoc(
      STATS_DOC_REF(),
      {
        totalViews: increment(0),
        uniqueVisitors: increment(0),
        matchesExplores: increment(section === 'matches' ? 1 : 0),
        servicesExplores: increment(section === 'services' ? 1 : 0),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking analytics failure should never interrupt visitors
  }
}

const WHATSAPP_CLICK_KEY = 'cs_wa_join_clicked_v1';

export async function trackWhatsAppJoinClick(isAdmin: boolean): Promise<void> {
  if (isAdmin) return;
  try {
    if (window.localStorage.getItem(WHATSAPP_CLICK_KEY) === '1') {
      return;
    }
    window.localStorage.setItem(WHATSAPP_CLICK_KEY, '1');

    await setDoc(
      STATS_DOC_REF(),
      {
        totalViews: increment(0),
        uniqueVisitors: increment(0),
        matchesExplores: increment(0),
        servicesExplores: increment(0),
        whatsappJoins: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking analytics failure should never interrupt visitors
  }
}

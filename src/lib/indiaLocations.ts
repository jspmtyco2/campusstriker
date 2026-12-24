import { getAllStates, getDistricts } from 'india-state-district';

export interface IndiaStateOption {
  code: string;
  name: string;
}

export interface IndiaPlaceSuggestion {
  name: string;
  district: string;
  state: string;
  pincode: string;
}

interface PostalPostOffice {
  Name?: string;
  Block?: string;
  District?: string;
  State?: string;
  Pincode?: string;
}

interface PostalApiEntry {
  Status?: string;
  Message?: string;
  PostOffice?: PostalPostOffice[] | null;
}

export const INDIA_STATES: IndiaStateOption[] = getAllStates()
  .map((s) => ({ code: s.code, name: s.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

const STATE_BY_NORM = new Map<string, IndiaStateOption>();
for (const st of INDIA_STATES) {
  STATE_BY_NORM.set(normalizeKey(st.name), st);
}

// Common India Post state/UT naming aliases mapped to india-state-district canonical names
const STATE_ALIASES: Record<string, string> = {
  nctofdelhi: 'Delhi',
  newdelhi: 'Delhi',
  delhi: 'Delhi',
  andamanandnicobar: 'Andaman and Nicobar Islands',
  andamanandnicobarislands: 'Andaman and Nicobar Islands',
  dadraandnagarhaveli: 'Dadra and Nagar Haveli and Daman and Diu',
  damananddiu: 'Dadra and Nagar Haveli and Daman and Diu',
  dadraandnagarhavelianddamananddiu: 'Dadra and Nagar Haveli and Daman and Diu',
  jammuandkashmir: 'Jammu and Kashmir',
  jammuandkashmirut: 'Jammu and Kashmir',
  telengana: 'Telangana',
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  uttaranchal: 'Uttarakhand',
  chattisgarh: 'Chhattisgarh',
};

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

export function findStateOption(rawState: string): IndiaStateOption | null {
  const key = normalizeKey(rawState);
  if (!key) return null;
  const direct = STATE_BY_NORM.get(key);
  if (direct) return direct;
  const aliasName = STATE_ALIASES[key];
  if (aliasName) {
    return STATE_BY_NORM.get(normalizeKey(aliasName)) ?? null;
  }
  return null;
}

export function findStateNameMatch(rawState: string): string {
  const match = findStateOption(rawState);
  return match ? match.name : rawState.trim();
}

export function getDistrictsByStateName(stateName: string): string[] {
  const opt = findStateOption(stateName);
  if (!opt) return [];
  const raw = getDistricts(opt.code);
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((d) => d.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
}

export function findDistrictNameMatch(stateName: string, rawDistrict: string): string {
  const trimmed = rawDistrict.trim();
  if (!trimmed) return '';
  const targetKey = normalizeKey(trimmed);
  const list = getDistrictsByStateName(stateName);
  const exact = list.find((d) => normalizeKey(d) === targetKey);
  if (exact) return exact;
  const partial = list.find(
    (d) => normalizeKey(d).includes(targetKey) || targetKey.includes(normalizeKey(d))
  );
  return partial ?? trimmed;
}

function cleanPlaceName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

const districtCache = new Map<string, string[]>();
const searchCache = new Map<string, IndiaPlaceSuggestion[]>();
const pincodeCache = new Map<
  string,
  { state: string; district: string; places: string[] } | null
>();

export async function lookupByPincode(
  pincode: string
): Promise<{ state: string; district: string; places: string[] } | null> {
  const cleanPin = pincode.replace(/\D/g, '');
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) return null;
  if (pincodeCache.has(cleanPin)) {
    return pincodeCache.get(cleanPin) ?? null;
  }

  try {
    const resp = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
    if (!resp.ok) return null;
    const json = (await resp.json()) as PostalApiEntry[];
    const first = json?.[0];
    if (!first || first.Status !== 'Success' || !Array.isArray(first.PostOffice) || first.PostOffice.length === 0) {
      pincodeCache.set(cleanPin, null);
      return null;
    }

    const firstPo = first.PostOffice[0];
    const state = findStateNameMatch(firstPo.State || '');
    const district = findDistrictNameMatch(state, firstPo.District || '');

    const namesSet = new Set<string>();
    for (const po of first.PostOffice) {
      if (po.Name) {
        const cleaned = cleanPlaceName(po.Name);
        if (cleaned) namesSet.add(cleaned);
      }
      if (po.Block && po.Block.toUpperCase() !== 'NA') {
        const cleanedBlock = cleanPlaceName(po.Block);
        if (cleanedBlock) namesSet.add(cleanedBlock);
      }
    }

    const result = {
      state,
      district,
      places: Array.from(namesSet).sort((a, b) => a.localeCompare(b)),
    };
    pincodeCache.set(cleanPin, result);
    return result;
  } catch {
    return null;
  }
}

export async function fetchPlacesByDistrict(
  stateName: string,
  districtName: string
): Promise<string[]> {
  const stateTrim = stateName.trim();
  const distTrim = districtName.trim();
  if (!distTrim) return [];

  const cacheKey = `${normalizeKey(stateTrim)}::${normalizeKey(distTrim)}`;
  if (districtCache.has(cacheKey)) {
    return districtCache.get(cacheKey) ?? [];
  }

  try {
    const resp = await fetch(
      `https://api.postalpincode.in/postoffice/${encodeURIComponent(distTrim)}`
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as PostalApiEntry[];
    const first = json?.[0];
    if (!first || first.Status !== 'Success' || !Array.isArray(first.PostOffice)) {
      districtCache.set(cacheKey, []);
      return [];
    }

    const targetStateKey = normalizeKey(findStateNameMatch(stateTrim));
    const targetDistKey = normalizeKey(distTrim);

    const namesSet = new Set<string>();
    for (const po of first.PostOffice) {
      const poStateKey = normalizeKey(findStateNameMatch(po.State || ''));
      const poDistKey = normalizeKey(po.District || '');
      const stateMatch = !targetStateKey || poStateKey === targetStateKey;
      const distMatch =
        poDistKey === targetDistKey ||
        poDistKey.includes(targetDistKey) ||
        targetDistKey.includes(poDistKey);
      if (stateMatch && distMatch && po.Name) {
        const cleaned = cleanPlaceName(po.Name);
        if (cleaned) namesSet.add(cleaned);
      }
    }

    const sorted = Array.from(namesSet).sort((a, b) => a.localeCompare(b)).slice(0, 250);
    districtCache.set(cacheKey, sorted);
    return sorted;
  } catch {
    return [];
  }
}

export async function searchPlacesByName(
  query: string,
  stateName?: string,
  districtName?: string
): Promise<IndiaPlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const stateTrim = (stateName || '').trim();
  const distTrim = (districtName || '').trim();
  const cacheKey = `${normalizeKey(trimmed)}::${normalizeKey(stateTrim)}::${normalizeKey(distTrim)}`;
  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey) ?? [];
  }

  try {
    const resp = await fetch(
      `https://api.postalpincode.in/postoffice/${encodeURIComponent(trimmed)}`
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as PostalApiEntry[];
    const first = json?.[0];
    if (!first || first.Status !== 'Success' || !Array.isArray(first.PostOffice)) {
      searchCache.set(cacheKey, []);
      return [];
    }

    const targetStateKey = stateTrim ? normalizeKey(findStateNameMatch(stateTrim)) : '';
    const targetDistKey = distTrim ? normalizeKey(distTrim) : '';

    const seen = new Set<string>();
    const out: IndiaPlaceSuggestion[] = [];
    for (const po of first.PostOffice) {
      if (!po.Name) continue;
      const resolvedState = findStateNameMatch(po.State || '');
      const resolvedDist = findDistrictNameMatch(resolvedState, po.District || '');
      const poStateKey = normalizeKey(resolvedState);
      const poDistKey = normalizeKey(resolvedDist);

      if (targetStateKey && poStateKey !== targetStateKey) continue;
      if (
        targetDistKey &&
        poDistKey !== targetDistKey &&
        !poDistKey.includes(targetDistKey) &&
        !targetDistKey.includes(poDistKey)
      ) {
        continue;
      }

      const name = cleanPlaceName(po.Name);
      const dedupeKey = `${normalizeKey(name)}|${poDistKey}|${poStateKey}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      out.push({
        name,
        district: resolvedDist,
        state: resolvedState,
        pincode: po.Pincode || '',
      });
      if (out.length >= 40) break;
    }

    searchCache.set(cacheKey, out);
    return out;
  } catch {
    return [];
  }
}

/**
 * Deduplication utilities for facility discovery.
 * Canonical key hashing + fuzzy near-duplicate detection.
 */

import { createHash } from 'crypto';

// ── Name normalization ───────────────────────────────────────────────────────

const STRIP_SUFFIXES = [
  'international', 'airport', 'port', 'terminal', 'station', 'yard',
  'depot', 'hub', 'center', 'centre', 'warehouse', 'factory', 'plant',
  'junction', 'siding', 'wharf', 'dock', 'quay', 'berth', 'pier',
  'complex', 'facility', 'zone', 'park', 'estate', 'sez',
];

const SUFFIX_RE = new RegExp(`\\b(${STRIP_SUFFIXES.join('|')})\\b`, 'gi');

export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .toLowerCase()
    .replace(SUFFIX_RE, '')
    .replace(/[^a-z0-9\s]/g, '')    // keep only alphanum + space
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Geohash ──────────────────────────────────────────────────────────────────

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/**
 * Encode lat/lng to a geohash string of given precision.
 * Precision 7 ≈ ±76m cells — appropriate for facility-level dedup.
 */
export function encodeGeohash(lat: number, lng: number, precision = 7): string {
  let latMin = -90, latMax = 90;
  let lngMin = -180, lngMax = 180;
  let hash = '';
  let bit = 0;
  let ch = 0;
  let isLng = true;

  while (hash.length < precision) {
    if (isLng) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) { ch |= (1 << (4 - bit)); lngMin = mid; }
      else { lngMax = mid; }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) { ch |= (1 << (4 - bit)); latMin = mid; }
      else { latMax = mid; }
    }
    isLng = !isLng;
    bit++;
    if (bit === 5) {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }
  return hash;
}

// ── Canonical key ────────────────────────────────────────────────────────────

/**
 * SHA-256 hash of normalized name + geohash + entity class.
 * Two facilities with the same canonical key are considered duplicates.
 */
export function canonicalKey(name: string, lat: number, lng: number, type: string): string {
  const input = `${normalizeName(name)}|${encodeGeohash(lat, lng, 7)}|${type}`;
  return createHash('sha256').update(input).digest('hex');
}

// ── Levenshtein distance ─────────────────────────────────────────────────────

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  // Use single-row DP for memory efficiency
  const len = b.length + 1;
  let prev = new Array(len);
  let curr = new Array(len);

  for (let j = 0; j < len; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j < len; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,      // deletion
        curr[j - 1] + 1,  // insertion
        prev[j - 1] + cost // substitution
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

// ── Haversine distance (km) ──────────────────────────────────────────────────

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Fuzzy duplicate detection ────────────────────────────────────────────────

/** Max distance (km) for two facilities of the same type to be considered near-duplicates. */
const DISTANCE_THRESHOLDS: Record<string, number> = {
  seaport: 0.5,
  airport: 2.0,
  rail_terminal: 0.3,
  warehouse: 0.15,
  distribution_center: 0.3,
  factory: 0.2,
  manufacturing_hub: 0.3,
  granary: 0.2,
  inland_port: 0.5,
  border_crossing: 0.3,
};

const DEFAULT_THRESHOLD_KM = 0.3;
const MAX_NAME_DIVERGENCE = 0.35; // names must be >= 65% similar

interface FacilityCandidate {
  name: string;
  lat: number;
  lng: number;
  type: string;
}

/**
 * Returns true if `candidate` is a near-duplicate of `existing`.
 * Both must have the same type, be within the distance threshold,
 * AND have normalized names that are >= 65% similar.
 */
export function isFuzzyDuplicate(candidate: FacilityCandidate, existing: FacilityCandidate): boolean {
  if (candidate.type !== existing.type) return false;

  const threshold = DISTANCE_THRESHOLDS[candidate.type] ?? DEFAULT_THRESHOLD_KM;
  const dist = haversineKm(candidate.lat, candidate.lng, existing.lat, existing.lng);
  if (dist > threshold) return false;

  const normA = normalizeName(candidate.name);
  const normB = normalizeName(existing.name);

  // If both names are empty after normalization, consider duplicate by proximity alone
  if (normA.length === 0 && normB.length === 0) return true;

  const maxLen = Math.max(normA.length, normB.length);
  if (maxLen === 0) return true;

  const divergence = levenshteinDistance(normA, normB) / maxLen;
  return divergence <= MAX_NAME_DIVERGENCE;
}

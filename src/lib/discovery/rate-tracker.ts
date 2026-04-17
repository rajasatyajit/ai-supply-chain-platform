/**
 * Sliding-window request rate tracker for off-peak detection.
 * Pure in-memory — no DB overhead. Resets on process restart (fine for rate detection).
 */

const SLOTS = 60; // 60 one-minute slots = 1 hour window
const SLOT_MS = 60_000;

const counts = new Int32Array(SLOTS);
let currentSlot = 0;
let lastSlotTime = Date.now();

function advanceSlots() {
  const now = Date.now();
  const elapsed = now - lastSlotTime;
  const slotsToAdvance = Math.min(Math.floor(elapsed / SLOT_MS), SLOTS);

  if (slotsToAdvance > 0) {
    for (let i = 1; i <= slotsToAdvance; i++) {
      currentSlot = (currentSlot + 1) % SLOTS;
      counts[currentSlot] = 0;
    }
    lastSlotTime = now - (elapsed % SLOT_MS);
  }
}

/** Call on every serving-path API request. */
export function recordRequest(): void {
  advanceSlots();
  counts[currentSlot]++;
}

/**
 * Average requests per minute over the last `windowMinutes` minutes.
 * Default window: 5 minutes.
 */
export function getRequestsPerMinute(windowMinutes = 5): number {
  advanceSlots();
  const window = Math.min(windowMinutes, SLOTS);
  let total = 0;
  for (let i = 0; i < window; i++) {
    const idx = (currentSlot - i + SLOTS) % SLOTS;
    total += counts[idx];
  }
  return total / window;
}

const OFF_PEAK_RPM = parseInt(process.env.OFFPEAK_RPM_THRESHOLD ?? '10', 10);
const OFF_PEAK_WINDOW = parseInt(process.env.OFFPEAK_WINDOW_MINUTES ?? '5', 10);

/** True when average request rate is below the off-peak threshold. */
export function isOffPeak(): boolean {
  return getRequestsPerMinute(OFF_PEAK_WINDOW) < OFF_PEAK_RPM;
}

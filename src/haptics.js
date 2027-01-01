// Light haptic feedback through the Vibration API. It follows the sound
// effects setting: nothing vibrates while sounds are muted, and devices
// without the API (Safari among them) simply ignore the call without error.

import { soundEnabled } from './audio.js';

function buzz(pattern) {
  if (!soundEnabled()) return;
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch (err) {
    // no haptics available here
  }
}

// A light tick as a card is picked up.
export function hapticPickup() {
  buzz(8);
}

// A firmer pulse when a card locks onto a foundation.
export function hapticFoundation() {
  buzz(24);
}

// A short double tick for an illegal drop.
export function hapticIllegal() {
  buzz([12, 60, 12]);
}

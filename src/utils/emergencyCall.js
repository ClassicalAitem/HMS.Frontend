/** Opens the emergency form. Give the patient when the nurse is already on their page. */
export const openEmergencyCall = (patient = null) =>
  window.dispatchEvent(new CustomEvent('hms:emergency-call', { detail: patient }));

export const placeOf = ({ ward, bedNumber } = {}) =>
  [ward, bedNumber && `bed ${String(bedNumber).replace(/^bed\s*/i, '')}`].filter(Boolean).join(', ');

export const waitedFor = (since, now = Date.now()) => {
  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${seconds} seconds ago`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
};

/** Plays notes one after the other: [pitch, seconds]. */
export const playNotes = (notes, loudness = 0.25) => {
  try {
    const context = new AudioContext();
    let at = context.currentTime;
    notes.forEach(([pitch, seconds]) => {
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = 'square';
      tone.frequency.value = pitch;
      volume.gain.value = loudness;
      tone.connect(volume).connect(context.destination);
      tone.start(at);
      at += seconds;
      tone.stop(at);
    });
    setTimeout(() => context.close(), (at - context.currentTime) * 1000 + 300);
  } catch {
    // Browsers block sound until the page has been clicked. The call is still on screen.
  }
};

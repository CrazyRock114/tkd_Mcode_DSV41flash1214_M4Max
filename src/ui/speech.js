// Optional Korean pronunciation via the browser's built-in speechSynthesis.
// Rules: only on a user gesture, never auto-play, silent fallback when the API
// is missing or throws, and the trigger button exposes aria-label + aria-pressed.

export function speechSupported() {
  return typeof window !== 'undefined'
    && !!window.speechSynthesis
    && typeof window.SpeechSynthesisUtterance === 'function';
}

export function stopKoreanSpeech() {
  try {
    if (speechSupported()) window.speechSynthesis.cancel();
  } catch (err) { /* silent fallback */ }
}

function setPressed(btn, on) {
  if (!btn) return;
  try { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); } catch (err) { /* noop */ }
}

/**
 * Speak a Korean word/phrase. Returns true only when the browser accepted the
 * utterance; on any failure it returns false without throwing or logging.
 */
export function speakKorean(text, btn = null) {
  if (!text || typeof text !== 'string') return false;
  try {
    if (!speechSupported()) { setPressed(btn, false); return false; }
    const synth = window.speechSynthesis;
    try { synth.cancel(); } catch (err) { /* noop */ }
    const u = new window.SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.rate = 0.85;
    u.pitch = 1;
    const done = () => setPressed(btn, false);
    u.onend = done;
    u.onerror = done;
    setPressed(btn, true);
    try {
      synth.speak(u);
    } catch (err) {
      done();
      return false;
    }
    // Some engines never fire onend/onerror; make sure the pressed state resets.
    setTimeout(done, 4500);
    return true;
  } catch (err) {
    setPressed(btn, false);
    return false;
  }
}

/** Toggle handler for a `[data-say-ko]` button. Never throws. */
export function speakFromButton(btn) {
  if (!btn) return false;
  let text = '';
  let pressed = false;
  try {
    text = btn.getAttribute('data-say-ko') || '';
    pressed = btn.getAttribute('aria-pressed') === 'true';
  } catch (err) { return false; }
  if (!text) return false;
  if (pressed) {
    stopKoreanSpeech();
    setPressed(btn, false);
    return false;
  }
  return speakKorean(text, btn);
}

/** Delegated click helper: returns true when the click hit a speech button. */
export function handleSpeechClick(target) {
  let btn = null;
  try { btn = target && target.closest ? target.closest('[data-say-ko]') : null; } catch (err) { btn = null; }
  if (!btn) return false;
  speakFromButton(btn);
  return true;
}

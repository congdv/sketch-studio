// Browser text-to-speech: free, offline, used for example readings only.

// Nicer system voices first (macOS "Premium"/"Enhanced"), else any English voice.
function pickVoice(): SpeechSynthesisVoice | undefined {
  const english = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  return english.find((v) => /premium|enhanced/i.test(v.name)) ?? english.find((v) => v.localService) ?? english[0];
}

export const canSpeak = () => typeof speechSynthesis !== 'undefined';

// Read text aloud; onEnd fires when it finishes or is stopped.
export function speak(text: string, pace: { rate: number; pitch: number }, onEnd: () => void) {
  speechSynthesis.cancel();
  const say = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) { say.voice = voice; }
  say.rate = pace.rate;
  say.pitch = pace.pitch;
  say.onend = onEnd;
  say.onerror = onEnd;
  speechSynthesis.speak(say);
}

export const stopSpeaking = () => { if (canSpeak()) { speechSynthesis.cancel(); } };

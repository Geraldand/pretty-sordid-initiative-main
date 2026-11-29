const SOUND_MUTE_KEY = "pretty-sordid-initiative/sound-muted";
const SOUND_VOLUME_KEY = "pretty-sordid-initiative/sound-volume";

let turnAudioInstance: HTMLAudioElement | null = null;

function getTurnAudio(): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  if (!turnAudioInstance) {
    turnAudioInstance = new Audio(`${import.meta.env.BASE_URL}turn.mp3`);
  }
  return turnAudioInstance;
}

export function getSoundVolume(): number {
  try {
    const raw = localStorage.getItem(SOUND_VOLUME_KEY);
    if (raw === null) return 0.7;
    const parsed = parseFloat(raw);
    if (isNaN(parsed)) return 0.7;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return 0.7;
  }
}

export function setSoundVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, volume));
  try {
    localStorage.setItem(SOUND_VOLUME_KEY, String(clamped));
    if (clamped > 0 && getSoundMuted()) {
      localStorage.setItem(SOUND_MUTE_KEY, "false");
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTE_KEY) === "true" || getSoundVolume() <= 0;
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(SOUND_MUTE_KEY, muted ? "true" : "false");
  } catch {
    // Ignore storage quota errors
  }
}

function playOneShot(filename: string, baseVolume: number): void {
  if (getSoundMuted()) return;
  const master = getSoundVolume();
  if (master <= 0) return;
  try {
    const audio = new Audio(`${import.meta.env.BASE_URL}${filename}`);
    audio.volume = Math.max(0, Math.min(1, baseVolume * master));
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback errors
  }
}

export function playClickSound(): void {
  playOneShot("click.mp3", 0.22);
}

export function playRollSound(): void {
  playOneShot("roll.mp3", 0.35);
}

export function playSwitchSound(): void {
  playOneShot("switch.mp3", 0.38);
}

export function playHealingSound(): void {
  playOneShot("healing.mp3", 0.42);
}

export function playTurnSound(): void {
  if (getSoundMuted()) return;
  const master = getSoundVolume();
  if (master <= 0) return;
  try {
    const audio = getTurnAudio();
    if (!audio) return;
    audio.volume = Math.max(0, Math.min(1, 0.14 * master));
    audio.currentTime = 0;
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback errors
  }
}

export function unlockTurnAudio(): void {
  try {
    const audio = getTurnAudio();
    if (!audio) return;
    audio
      .play()
      .then(() => {
        audio.pause();
        audio.currentTime = 0;
      })
      .catch(() => {});
  } catch {
    // Ignore audio unlock errors
  }
}
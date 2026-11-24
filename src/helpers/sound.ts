const SOUND_MUTE_KEY = "pretty-sordid-initiative/sound-muted";

let turnAudioInstance: HTMLAudioElement | null = null;

function getTurnAudio(): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  if (!turnAudioInstance) {
    turnAudioInstance = new Audio(`${import.meta.env.BASE_URL}turn.mp3`);
    turnAudioInstance.volume = 0.08;
  }
  return turnAudioInstance;
}

export function getSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTE_KEY) === "true";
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

function playOneShot(filename: string, volume: number): void {
  if (getSoundMuted()) return;
  try {
    const audio = new Audio(`${import.meta.env.BASE_URL}${filename}`);
    audio.volume = volume;
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback errors
  }
}

export function playClickSound(): void {
  playOneShot("click.mp3", 0.16);
}

export function playRollSound(): void {
  playOneShot("roll.mp3", 0.28);
}

export function playSwitchSound(): void {
  playOneShot("switch.mp3", 0.3);
}

export function playTurnSound(): void {
  if (getSoundMuted()) return;
  try {
    const audio = getTurnAudio();
    if (!audio) return;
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
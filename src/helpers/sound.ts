const SOUND_MUTE_KEY = "pretty-sordid-initiative/sound-muted";
const SOUND_VOLUME_KEY = "pretty-sordid-initiative/sound-volume";

const audioPool: Record<string, HTMLAudioElement> = {};
let audioUnlocked = false;

function getPooledAudio(filename: string): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  if (!audioPool[filename]) {
    const audio = new Audio(`${import.meta.env.BASE_URL}${filename}`);
    audio.preload = "auto";
    audioPool[filename] = audio;
  }
  return audioPool[filename];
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

function playPooledSound(filename: string, baseVolume: number): void {
  if (getSoundMuted()) return;
  const master = getSoundVolume();
  if (master <= 0) return;
  try {
    const audio = getPooledAudio(filename);
    if (!audio) return;
    audio.muted = false;
    audio.volume = Math.max(0, Math.min(1, baseVolume * master));
    audio.currentTime = 0;
    audio.play().catch(() => {});
  } catch {
    // Ignore audio playback errors
  }
}

export function playClickSound(): void {
  playPooledSound("click.mp3", 0.22);
}

export function playRollSound(): void {
  playPooledSound("roll.mp3", 0.35);
}

export function playSwitchSound(): void {
  playPooledSound("switch.mp3", 0.38);
}

export function playHealingSound(): void {
  playPooledSound("healing.mp3", 0.42);
}

export function playTurnSound(): void {
  playPooledSound("turn.mp3", 0.14);
}

// Silently prime audio context and cached sound elements during a user gesture
export function unlockAllAudio(): void {
  if (audioUnlocked) return;
  audioUnlocked = true;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    }
  } catch {
    // Ignore Web Audio unlock errors
  }

  const preloadFiles = ["turn.mp3", "switch.mp3", "roll.mp3", "healing.mp3"];
  for (const file of preloadFiles) {
    try {
      const audio = getPooledAudio(file);
      if (!audio) continue;
      audio.muted = true;
      audio
        .play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
        })
        .catch(() => {
          audio.muted = false;
        });
    } catch {
      // Ignore individual element unlock errors
    }
  }
}

export function unlockTurnAudio(): void {
  unlockAllAudio();
}
import bellSoundUrl from '../assets/sounds/bell.wav';
import digitalSoundUrl from '../assets/sounds/digital.wav';

export type BuiltInSound = 'bell' | 'digital' | 'shutter';

const BUILTIN_AUDIO_URLS: Partial<Record<BuiltInSound, string>> = {
  bell: bellSoundUrl,
  digital: digitalSoundUrl,
};

let activeAudio: HTMLAudioElement | null = null;

function stopActiveAudio(): void {
  if (activeAudio) {
    if (typeof activeAudio.pause === 'function') activeAudio.pause();
    try {
      activeAudio.currentTime = 0;
    } catch {
      /* ignore */
    }
    activeAudio = null;
  }
}

function scheduleContextClose(ctx: AudioContext, delayMs: number): void {
  setTimeout(() => {
    try {
      if (typeof ctx.close === 'function') {
        Promise.resolve(ctx.close()).catch(() => {
          /* ignore AudioContext close error */
        });
      }
    } catch {
      /* ignore synchronous AudioContext close error */
    }
  }, delayMs);
}

/**
 * Synthesizes a built-in notification/timer tone offline using the Web Audio API.
 * Returns true if playback started, or false if muted, unsupported, or failed.
 */
export function playBuiltInSound(name: BuiltInSound, volume: number): boolean {
  const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) : 0;
  const vol = clamped / 100;
  if (vol <= 0) return false;

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      Promise.resolve(ctx.resume()).catch(() => {
        /* ignore AudioContext resume error */
      });
    }

    const now = ctx.currentTime ?? 0;

    if (name === 'bell') {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      gain.connect(ctx.destination);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      osc1.connect(gain);
      osc1.start(now);
      osc1.stop(now + 0.8);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1760, now);
      osc2.connect(gain);
      osc2.start(now);
      osc2.stop(now + 0.8);

      scheduleContextClose(ctx, 900);
      return true;
    }

    if (name === 'digital') {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.setValueAtTime(0.001, now + 0.1);
      gain.gain.setValueAtTime(vol, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1000, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.33);

      scheduleContextClose(ctx, 450);
      return true;
    }

    if (name === 'shutter') {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.08);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.09);

      scheduleContextClose(ctx, 200);
      return true;
    }

    scheduleContextClose(ctx, 0);
    return false;
  } catch (err) {
    console.error('Built-in sound playback failed', err);
    return false;
  }
}

/**
 * Plays either a built-in Web Audio sound ('bell' | 'digital' | 'shutter')
 * or a local audio file via the Electron media:/// protocol.
 */
export function playSoundEffect(
  sound: string | undefined,
  volume: number,
  dndMode = false
): void {
  if (dndMode || !sound || !Number.isFinite(volume) || volume <= 0) return;

  if (sound === 'bell' || sound === 'digital') {
    const assetUrl = BUILTIN_AUDIO_URLS[sound];
    if (assetUrl && typeof Audio !== 'undefined') {
      try {
        stopActiveAudio();
        const audio = new Audio(assetUrl);
        audio.volume = Math.max(0, Math.min(1, volume / 100));
        activeAudio = audio;
        Promise.resolve(audio.play()).catch(() => {
          playBuiltInSound(sound, volume);
        });
        return;
      } catch {
        playBuiltInSound(sound, volume);
        return;
      }
    }
    playBuiltInSound(sound, volume);
    return;
  }

  if (sound === 'shutter') {
    playBuiltInSound(sound, volume);
    return;
  }

  try {
    stopActiveAudio();
    const encodedPath = sound
      .replace(/\\/g, '/')
      .split('/')
      .map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg)))
      .join('/')
      .replace(/^\/+/, '');
    const audio = new Audio(`media:///${encodedPath}`);
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    activeAudio = audio;
    Promise.resolve(audio.play()).catch((err) => console.error('Audio play failed', err));
  } catch (err) {
    console.error('Audio play failed', err);
  }
}

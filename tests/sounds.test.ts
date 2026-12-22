// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { playBuiltInSound, playSoundEffect } from '../src/utils/sounds';

interface MockOscillator {
  type: OscillatorType;
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface MockGain {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
}

interface MockCtxRecord {
  oscillators: MockOscillator[];
  gains: MockGain[];
  close: ReturnType<typeof vi.fn>;
  resume: ReturnType<typeof vi.fn>;
}

interface MockAudioRecord {
  src: string;
  volume: number;
  currentTime: number;
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
}

function walkTsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('sounds utility', () => {
  let ctxRecords: MockCtxRecord[];
  let audioRecords: MockAudioRecord[];

  const createMockAudioContextClass = () => {
    return class MockAudioContext {
      currentTime = 0;
      state: AudioContextState = 'running';
      destination = {};
      close = vi.fn().mockResolvedValue(undefined);
      resume = vi.fn().mockResolvedValue(undefined);
      private record: MockCtxRecord;

      constructor() {
        this.record = {
          oscillators: [],
          gains: [],
          close: this.close,
          resume: this.resume,
        };
        ctxRecords.push(this.record);
      }

      createOscillator(): MockOscillator {
        const osc: MockOscillator = {
          type: 'sine',
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
        this.record.oscillators.push(osc);
        return osc;
      }

      createGain(): MockGain {
        const gain: MockGain = {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
        this.record.gains.push(gain);
        return gain;
      }
    };
  };

  beforeEach(() => {
    ctxRecords = [];
    audioRecords = [];
    vi.useFakeTimers();

    vi.stubGlobal('AudioContext', createMockAudioContextClass());
    vi.stubGlobal(
      'Audio',
      class MockAudio {
        src: string;
        volume = 1;
        currentTime = 0;
        play = vi.fn().mockResolvedValue(undefined);
        pause = vi.fn();
        constructor(src: string) {
          this.src = src;
          audioRecords.push(this);
        }
      }
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('synthesizes bell with two sine oscillators and gain scaled by volume (0.5 for 50)', () => {
    const ok = playBuiltInSound('bell', 50);

    expect(ok).toBe(true);
    expect(audioRecords).toHaveLength(0);
    expect(ctxRecords).toHaveLength(1);

    const ctx = ctxRecords[0];
    expect(ctx.gains).toHaveLength(1);
    expect(ctx.gains[0].gain.setValueAtTime).toHaveBeenCalledWith(0.5, 0);
    expect(ctx.oscillators).toHaveLength(2);
    expect(ctx.oscillators[0].type).toBe('sine');
    expect(ctx.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(880, 0);
    expect(ctx.oscillators[1].type).toBe('sine');
    expect(ctx.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(1760, 0);
    expect(ctx.oscillators[0].start).toHaveBeenCalledTimes(1);
    expect(ctx.oscillators[1].start).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(900);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });

  it('synthesizes digital square pulses with gain scaled by volume (0.5 for 50)', () => {
    const ok = playBuiltInSound('digital', 50);

    expect(ok).toBe(true);
    expect(audioRecords).toHaveLength(0);
    expect(ctxRecords).toHaveLength(1);

    const ctx = ctxRecords[0];
    expect(ctx.gains).toHaveLength(1);
    expect(ctx.gains[0].gain.setValueAtTime).toHaveBeenCalledWith(0.5, 0);
    expect(ctx.oscillators).toHaveLength(1);
    expect(ctx.oscillators[0].type).toBe('square');
    expect(ctx.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(1000, 0);
    expect(ctx.oscillators[0].start).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(450);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });

  it('synthesizes shutter click with gain scaled by volume (0.5 for 50)', () => {
    const ok = playBuiltInSound('shutter', 50);

    expect(ok).toBe(true);
    expect(audioRecords).toHaveLength(0);
    expect(ctxRecords).toHaveLength(1);

    const ctx = ctxRecords[0];
    expect(ctx.gains).toHaveLength(1);
    expect(ctx.gains[0].gain.setValueAtTime).toHaveBeenCalledWith(0.5, 0);
    expect(ctx.oscillators).toHaveLength(1);
    expect(ctx.oscillators[0].type).toBe('triangle');
    expect(ctx.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(1200, 0);
    expect(ctx.oscillators[0].frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(400, 0.08);
    expect(ctx.oscillators[0].start).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(200);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });

  it('clamps volume and returns false without creating AudioContext when volume <= 0', () => {
    expect(playBuiltInSound('bell', 0)).toBe(false);
    expect(playBuiltInSound('digital', -10)).toBe(false);
    expect(playBuiltInSound('shutter', Number.NaN)).toBe(false);
    expect(ctxRecords).toHaveLength(0);

    expect(playBuiltInSound('shutter', 150)).toBe(true);
    expect(ctxRecords).toHaveLength(1);
    expect(ctxRecords[0].gains[0].gain.setValueAtTime).toHaveBeenCalledWith(1, 0);
  });

  it('falls back to webkitAudioContext and handles missing or throwing AudioContext safely', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', createMockAudioContextClass());
    expect(playBuiltInSound('bell', 50)).toBe(true);
    expect(ctxRecords).toHaveLength(1);

    vi.stubGlobal('webkitAudioContext', undefined);
    expect(playBuiltInSound('bell', 50)).toBe(false);

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {
      /* suppress expected test error log */
    });
    vi.stubGlobal(
      'AudioContext',
      class ThrowingAudioContext {
        constructor() {
          throw new Error('audio disabled');
        }
      }
    );
    expect(playBuiltInSound('bell', 50)).toBe(false);
    expect(errSpy).toHaveBeenCalledTimes(1);
  });

  it('plays nothing when dndMode=true, sound is empty, or volume=0', () => {
    playSoundEffect('bell', 50, true);
    playSoundEffect('C:\\sounds\\custom.mp3', 50, true);
    playSoundEffect('bell', 0, false);
    playSoundEffect('C:\\sounds\\custom.mp3', 0, false);
    playSoundEffect('', 50, false);
    playSoundEffect(undefined, 50, false);

    expect(ctxRecords).toHaveLength(0);
    expect(audioRecords).toHaveLength(0);
  });

  it('plays custom local audio files via media:/// protocol', () => {
    playSoundEffect('C:\\Users\\Test\\ding.mp3', 60, false);

    expect(ctxRecords).toHaveLength(0);
    expect(audioRecords).toHaveLength(1);
    expect(audioRecords[0].src).toBe('media:///C:/Users/Test/ding.mp3');
    expect(audioRecords[0].volume).toBeCloseTo(0.6);
    expect(audioRecords[0].play).toHaveBeenCalledTimes(1);
  });

  it('plays bundled WAV audio assets for bell and digital in playSoundEffect', () => {
    playSoundEffect('bell', 50, false);
    playSoundEffect('digital', 80, false);

    expect(ctxRecords).toHaveLength(0);
    expect(audioRecords).toHaveLength(2);
    expect(audioRecords[0].src).toContain('bell.wav');
    expect(audioRecords[0].volume).toBeCloseTo(0.5);
    expect(audioRecords[1].src).toContain('digital.wav');
    expect(audioRecords[1].volume).toBeCloseTo(0.8);
  });

  it('pauses the previous Audio instance on rapid consecutive playSoundEffect calls', () => {
    playSoundEffect('bell', 50, false);
    playSoundEffect('digital', 70, false);

    expect(audioRecords).toHaveLength(2);
    expect(audioRecords[0].pause).toHaveBeenCalledTimes(1);
    expect(audioRecords[0].currentTime).toBe(0);
    expect(audioRecords[1].pause).not.toHaveBeenCalled();
  });

  it('has no mixkit.co references anywhere in src/', () => {
    const srcFiles = walkTsFiles(path.join(process.cwd(), 'src'));
    expect(srcFiles.length).toBeGreaterThan(0);

    const offending = srcFiles.filter((filePath) =>
      fs.readFileSync(filePath, 'utf8').toLowerCase().includes('mixkit.co')
    );
    expect(offending).toEqual([]);
  });
});

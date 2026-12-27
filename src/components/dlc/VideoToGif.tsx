import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Download,
  Film,
  Loader2,
  RotateCcw,
  Scissors,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import {
  encodeGifAsync,
  estimateGifDimensions,
  formatFileSize,
  type GifFrameInput,
} from '../../utils/gifEncoder';

type DirectionMode = 'normal' | 'reverse' | 'boomerang';

const FPS_OPTIONS = [8, 10, 12, 15, 20, 24];
const WIDTH_OPTIONS = [
  { value: 320, label: '320px' },
  { value: 480, label: '480px' },
  { value: 640, label: '640px' },
  { value: 800, label: '800px' },
  { value: 0, label: 'Original' },
];
const SPEED_OPTIONS = [0.5, 1, 1.5, 2];

function seekVideoTo(
  video: HTMLVideoElement,
  timeSec: number,
  isStale: () => boolean,
  timeoutMs = 5000
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (isStale()) {
      resolve();
      return;
    }
    const maxDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const clamped = Math.max(0, Math.min(maxDur, timeSec));
    if (Math.abs(video.currentTime - clamped) < 0.004 && video.readyState >= 2) {
      resolve();
      return;
    }
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poll);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      if (err) reject(err);
      else resolve();
    };
    const onSeeked = () => finish();
    const onError = () => finish(new Error('Failed to seek video frame'));
    const timer = setTimeout(() => finish(new Error('Timed out while seeking video frame')), timeoutMs);
    const poll = setInterval(() => {
      if (isStale()) finish();
    }, 60);
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = clamped;
  });
}

function yieldFrame(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

export default function VideoToGif() {
  const { language } = useSettings();
  const lang = language as Lang;

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState('');
  const [videoMeta, setVideoMeta] = useState<{ duration: number; width: number; height: number } | null>(null);

  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [fps, setFps] = useState(12);
  const [maxWidth, setMaxWidth] = useState(480);
  const [speed, setSpeed] = useState(1);
  const [direction, setDirection] = useState<DirectionMode>('normal');

  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressPhase, setProgressPhase] = useState<'extract' | 'encode'>('extract');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [gifResult, setGifResult] = useState<{
    url: string;
    bytes: number;
    width: number;
    height: number;
    frames: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const jobIdRef = useRef(0);
  const videoUrlRef = useRef<string | null>(null);
  const gifUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      jobIdRef.current += 1;
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (gifUrlRef.current) URL.revokeObjectURL(gifUrlRef.current);
    };
  }, []);

  const clearGifResult = useCallback(() => {
    if (gifUrlRef.current) {
      URL.revokeObjectURL(gifUrlRef.current);
      gifUrlRef.current = null;
    }
    setGifResult(null);
  }, []);

  const loadVideoFile = useCallback((file: File) => {
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
      setErrorMsg(t(lang, 'v2gUnsupportedError'));
      return;
    }
    jobIdRef.current += 1;
    setIsConverting(false);
    setProgressPct(0);
    clearGifResult();
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    videoUrlRef.current = nextUrl;
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setVideoMeta(null);
    setStartSec(0);
    setEndSec(0);
    setErrorMsg(null);
  }, [clearGifResult, lang]);

  const handleReset = useCallback(() => {
    jobIdRef.current += 1;
    clearGifResult();
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setVideoUrl(null);
    setVideoName('');
    setVideoMeta(null);
    setIsConverting(false);
    setProgressPct(0);
    setErrorMsg(null);
  }, [clearGifResult]);

  const handleVideoLoaded = () => {
    const v = videoRef.current;
    if (!v) return;
    if (!Number.isFinite(v.duration) || v.duration <= 0) {
      setVideoMeta(null);
      setErrorMsg(t(lang, 'v2gUnsupportedError'));
      return;
    }
    const dur = Math.round(v.duration * 100) / 100;
    setVideoMeta({
      duration: dur,
      width: v.videoWidth || 480,
      height: v.videoHeight || 270,
    });
    setStartSec(0);
    setEndSec(Math.min(dur, 10));
    setErrorMsg(null);
  };

  const handleVideoError = () => {
    jobIdRef.current += 1;
    setIsConverting(false);
    setVideoMeta(null);
    setErrorMsg(t(lang, 'v2gUnsupportedError'));
  };

  const applyDiscordPreset = () => {
    setMaxWidth(480);
    setFps(12);
    if (videoMeta) {
      const minClip = Math.min(0.2, videoMeta.duration);
      const nextEnd = Math.min(videoMeta.duration, Math.round((startSec + 10) * 100) / 100);
      setEndSec(Math.min(videoMeta.duration, Math.max(startSec + minClip, nextEnd)));
    }
  };

  const handleConvert = async () => {
    const v = videoRef.current;
    if (!v || !videoMeta || isConverting) return;

    const minStep = Math.min(0.05, videoMeta.duration);
    const safeStart = Math.max(0, Math.min(startSec, Math.max(0, videoMeta.duration - minStep)));
    const safeEnd = Math.min(videoMeta.duration, Math.max(safeStart + minStep, endSec));
    const clipDuration = Math.max(0.02, safeEnd - safeStart);

    const myJobId = ++jobIdRef.current;
    const isStale = () => jobIdRef.current !== myJobId;
    clearGifResult();
    setErrorMsg(null);
    setIsConverting(true);
    setProgressPhase('extract');
    setProgressPct(0);

    try {
      v.pause();
      const { width, height } = estimateGifDimensions(videoMeta.width, videoMeta.height, maxWidth);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      const totalFrames = Math.max(1, Math.min(360, Math.round(clipDuration * fps)));
      const stepSec = clipDuration / totalFrames;
      const delayCs = Math.max(2, Math.round(100 / (fps * speed)));

      const captured: GifFrameInput[] = [];
      for (let i = 0; i < totalFrames; i++) {
        if (isStale()) return;
        const targetTime = Math.min(videoMeta.duration, safeStart + i * stepSec);
        await seekVideoTo(v, targetTime, isStale);
        if (isStale()) return;
        ctx.drawImage(v, 0, 0, width, height);
        const imgData = ctx.getImageData(0, 0, width, height);
        captured.push({ rgba: imgData.data, delayCs });
        setProgressPct(Math.round(((i + 1) / totalFrames) * 65));
        await yieldFrame();
      }

      if (isStale()) return;

      let ordered = captured;
      if (direction === 'reverse') {
        ordered = [...captured].reverse();
      } else if (direction === 'boomerang' && captured.length > 2) {
        ordered = [...captured, ...captured.slice(1, -1).reverse()];
      }

      setProgressPhase('encode');
      setProgressPct(66);
      await yieldFrame();
      if (isStale()) return;

      const bytes = await encodeGifAsync(ordered, width, height, 0, {
        isCancelled: isStale,
        onProgress: (done, total) => {
          if (!isStale()) {
            setProgressPct(66 + Math.round((done / total) * 33));
          }
        },
      });
      if (!bytes || isStale()) return;

      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
      const nextGifUrl = URL.createObjectURL(blob);
      if (gifUrlRef.current) URL.revokeObjectURL(gifUrlRef.current);
      gifUrlRef.current = nextGifUrl;

      setGifResult({
        url: nextGifUrl,
        bytes: bytes.byteLength,
        width,
        height,
        frames: ordered.length,
      });
      setProgressPct(100);
    } catch (err) {
      if (!isStale()) {
        setErrorMsg(err instanceof Error ? err.message : t(lang, 'v2gConvertError'));
      }
    } finally {
      if (!isStale()) {
        setIsConverting(false);
      }
    }
  };

  const handleSaveGif = () => {
    if (!gifResult) return;
    const baseName = videoName.replace(/\.[^.]+$/, '') || 'clip';
    const a = document.createElement('a');
    a.href = gifResult.url;
    a.download = `${baseName}.gif`;
    a.click();
  };

  const targetDims = videoMeta
    ? estimateGifDimensions(videoMeta.width, videoMeta.height, maxWidth)
    : null;

  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      padding: 16,
      overflowY: 'auto',
      color: 'var(--text-main)',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 9,
            background: 'rgba(var(--accent-rgb, 234,179,8), 0.14)',
            border: '1px solid var(--glass-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--accent)',
          }}>
            <Film size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{t(lang, 'dlc_videoToGif_name')}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t(lang, 'v2gSubtitle')}</div>
          </div>
        </div>
        {videoUrl && (
          <button
            type="button"
            className="action-btn"
            onClick={handleReset}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', fontSize: 12 }}
          >
            <RotateCcw size={13} />
            <span>{t(lang, 'v2gNewVideo')}</span>
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
        style={{ display: 'none' }}
        onChange={e => {
          const f = e.target.files?.[0];
          if (f) loadVideoFile(f);
          e.target.value = '';
        }}
      />

      {errorMsg && (
        <div style={{
          padding: '8px 12px',
          borderRadius: 8,
          background: 'rgba(239, 68, 68, 0.14)',
          border: '1px solid rgba(239, 68, 68, 0.4)',
          color: '#f87171',
          fontSize: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}>
          <span>{errorMsg}</span>
          <button type="button" className="icon-btn" onClick={() => setErrorMsg(null)} style={{ padding: 2 }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Dropzone when no video loaded */}
      {!videoUrl && (
        <div
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={e => {
            e.preventDefault();
            setIsDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) loadVideoFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          style={{
            flex: 1,
            minHeight: 260,
            border: `2px dashed ${isDragging ? 'var(--accent)' : 'var(--glass-border)'}`,
            borderRadius: 14,
            background: isDragging ? 'rgba(var(--accent-rgb, 234,179,8), 0.08)' : 'var(--bg-card)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            cursor: 'pointer',
            padding: 24,
            textAlign: 'center',
            transition: 'all 0.15s',
          }}
        >
          <Upload size={34} style={{ color: 'var(--accent)' }} />
          <div style={{ fontWeight: 600, fontSize: 14 }}>{t(lang, 'v2gDropTitle')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 360 }}>{t(lang, 'v2gDropHint')}</div>
          <button
            type="button"
            className="action-btn active"
            style={{ marginTop: 6, padding: '7px 14px', fontSize: 12 }}
          >
            {t(lang, 'v2gSelectFile')}
          </button>
        </div>
      )}

      {/* Loaded video workspace */}
      {videoUrl && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: gifResult ? '1fr 1fr' : '1fr',
            gap: 14,
          }}>
            {/* Source video preview */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              borderRadius: 12,
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {videoName}
                </span>
                {videoMeta && (
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                    {videoMeta.width}×{videoMeta.height} · {videoMeta.duration.toFixed(1)}s
                  </span>
                )}
              </div>
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                onLoadedMetadata={handleVideoLoaded}
                onError={handleVideoError}
                style={{
                  width: '100%',
                  maxHeight: 240,
                  borderRadius: 8,
                  background: '#000',
                }}
              />
            </div>

            {/* Generated GIF preview */}
            {gifResult && (
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--glass-border)',
                borderRadius: 12,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                  <span style={{ fontWeight: 600 }}>{t(lang, 'v2gResultTitle')}</span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    background: gifResult.bytes <= 10 * 1024 * 1024 ? 'rgba(34,197,94,0.16)' : 'rgba(245,158,11,0.16)',
                    color: gifResult.bytes <= 10 * 1024 * 1024 ? '#4ade80' : '#fbbf24',
                  }}>
                    {formatFileSize(gifResult.bytes)} · {gifResult.width}×{gifResult.height} · {gifResult.frames}f
                  </span>
                </div>
                <div style={{
                  flex: 1,
                  minHeight: 180,
                  maxHeight: 240,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: '#0b0b10',
                  borderRadius: 8,
                  overflow: 'hidden',
                }}>
                  <img
                    src={gifResult.url}
                    alt="GIF preview"
                    style={{ maxWidth: '100%', maxHeight: 236, objectFit: 'contain' }}
                  />
                </div>
                <button
                  type="button"
                  className="action-btn active"
                  onClick={handleSaveGif}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px 12px', fontSize: 13 }}
                >
                  <Download size={15} />
                  <span>{t(lang, 'v2gSaveGif')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Controls */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--glass-border)',
            borderRadius: 12,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700 }}>
                <Scissors size={14} style={{ color: 'var(--accent)' }} />
                <span>{t(lang, 'v2gTrimRange')}</span>
                {targetDims && (
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                    ({targetDims.width}×{targetDims.height})
                  </span>
                )}
              </div>
              <button
                type="button"
                className="action-btn"
                onClick={applyDiscordPreset}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', fontSize: 11 }}
              >
                <Sparkles size={12} style={{ color: 'var(--accent)' }} />
                <span>{t(lang, 'v2gDiscordPreset')}</span>
              </button>
            </div>

            {videoMeta && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    <span>{t(lang, 'v2gStartSec')}: {startSec.toFixed(1)}s</span>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = Math.max(0, Math.min(videoMeta.duration, videoRef.current?.currentTime ?? 0));
                        const minGap = Math.min(0.2, videoMeta.duration);
                        const nextStart = Math.max(0, Math.min(cur, Math.max(0, endSec - minGap)));
                        setStartSec(Math.round(nextStart * 10) / 10);
                      }}
                      style={{
                        background: 'transparent', border: 'none', color: 'var(--accent)',
                        cursor: 'pointer', fontSize: 11, padding: 0,
                      }}
                    >
                      {t(lang, 'v2gUseCurrent')}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, Math.min(videoMeta.duration, endSec - Math.min(0.1, videoMeta.duration)))}
                    step={0.1}
                    value={startSec}
                    onChange={e => setStartSec(Number(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--accent)' }}
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    <span>{t(lang, 'v2gEndSec')}: {endSec.toFixed(1)}s</span>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = Math.max(0, Math.min(videoMeta.duration, videoRef.current?.currentTime ?? videoMeta.duration));
                        const minGap = Math.min(0.2, videoMeta.duration);
                        const nextEnd = Math.min(videoMeta.duration, Math.max(cur, Math.min(videoMeta.duration, startSec + minGap)));
                        setEndSec(Math.round(nextEnd * 10) / 10);
                      }}
                      style={{
                        background: 'transparent', border: 'none', color: 'var(--accent)',
                        cursor: 'pointer', fontSize: 11, padding: 0,
                      }}
                    >
                      {t(lang, 'v2gUseCurrent')}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={Math.min(videoMeta.duration, startSec + Math.min(0.1, videoMeta.duration))}
                    max={videoMeta.duration}
                    step={0.1}
                    value={endSec}
                    onChange={e => setEndSec(Number(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--accent)' }}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{t(lang, 'v2gFps')}</span>
                <select
                  value={fps}
                  onChange={e => setFps(Number(e.target.value))}
                  style={{
                    background: 'var(--bg-main)', color: 'var(--text-main)',
                    border: '1px solid var(--glass-border)', borderRadius: 7, padding: '6px 8px', fontSize: 12,
                  }}
                >
                  {FPS_OPTIONS.map(v => <option key={v} value={v}>{v} FPS</option>)}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{t(lang, 'v2gWidth')}</span>
                <select
                  value={maxWidth}
                  onChange={e => setMaxWidth(Number(e.target.value))}
                  style={{
                    background: 'var(--bg-main)', color: 'var(--text-main)',
                    border: '1px solid var(--glass-border)', borderRadius: 7, padding: '6px 8px', fontSize: 12,
                  }}
                >
                  {WIDTH_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.value === 0 ? t(lang, 'v2gWidthOriginal') : opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{t(lang, 'v2gSpeed')}</span>
                <select
                  value={speed}
                  onChange={e => setSpeed(Number(e.target.value))}
                  style={{
                    background: 'var(--bg-main)', color: 'var(--text-main)',
                    border: '1px solid var(--glass-border)', borderRadius: 7, padding: '6px 8px', fontSize: 12,
                  }}
                >
                  {SPEED_OPTIONS.map(s => <option key={s} value={s}>{s}×</option>)}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{t(lang, 'v2gDirection')}</span>
                <select
                  value={direction}
                  onChange={e => setDirection(e.target.value as DirectionMode)}
                  style={{
                    background: 'var(--bg-main)', color: 'var(--text-main)',
                    border: '1px solid var(--glass-border)', borderRadius: 7, padding: '6px 8px', fontSize: 12,
                  }}
                >
                  <option value="normal">{t(lang, 'v2gDirNormal')}</option>
                  <option value="reverse">{t(lang, 'v2gDirReverse')}</option>
                  <option value="boomerang">{t(lang, 'v2gDirBoomerang')}</option>
                </select>
              </label>
            </div>

            {isConverting && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>{progressPhase === 'extract' ? t(lang, 'v2gPhaseExtract') : t(lang, 'v2gPhaseEncode')}</span>
                  <span>{progressPct}%</span>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-main)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${progressPct}%`,
                    height: '100%',
                    background: 'var(--accent)',
                    transition: 'width 0.15s',
                  }} />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="action-btn active"
                disabled={!videoMeta || isConverting}
                onClick={handleConvert}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '9px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  opacity: !videoMeta || isConverting ? 0.6 : 1,
                }}
              >
                {isConverting ? <Loader2 size={15} className="spinner" /> : <Film size={15} />}
                <span>{isConverting ? t(lang, 'v2gConverting') : t(lang, 'v2gConvertBtn')}</span>
              </button>
              {isConverting && (
                <button
                  type="button"
                  className="action-btn outline-danger"
                  onClick={() => { jobIdRef.current += 1; setIsConverting(false); }}
                  style={{ padding: '9px 14px', fontSize: 12 }}
                >
                  {t(lang, 'v2gCancel')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

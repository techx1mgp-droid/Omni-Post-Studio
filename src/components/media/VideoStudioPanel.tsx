import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  Send,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { STUDIO_CREATIVE_LIBRARY } from '../../data/demoWorkspace';
import type { AspectRatioOption } from '../../types/studio';
import type {
  CameraMotionPreset,
  FrameTransitionPreset,
  MotionPlanResponse,
  StoryboardScene,
} from '../../types/media';
import {
  drawAnimatedFrame,
  getCanvasDimensions,
  getSupportedVideoMimeType,
  imageUrlToBase64DataUrl,
  loadImageElement,
} from './canvasRenderer';

type VideoToolMode = 'animate' | 'image2video' | 'text2video' | 'clip_editor';

interface VideoStudioPanelProps {
  initialStartFrameUrl: string;
  initialPrompt?: string;
  initialClipUrl?: string | null;
  initialMode?: VideoToolMode;
  onAttachVideoToPost: (videoUrl: string, aspectRatio: AspectRatioOption) => void;
  onCaptureFrameToImageEditor: (frameDataUrl: string) => void;
}

const DEFAULT_SCENES: StoryboardScene[] = [
  {
    kicker: '01 · OPENING HOOK',
    headline: 'Built for Modern Daily Rituals',
    subline: 'Engineered materials, studio-grade craft, zero visual clutter.',
    bgHex: '#0F172A',
    accentHex: '#2563EB',
  },
  {
    kicker: '02 · PROOF POINT',
    headline: 'Designed to Outlast Every Season',
    subline: 'Tested across 10,000 real-world cycles with a 45-day trial.',
    bgHex: '#1E293B',
    accentHex: '#0EA5E9',
  },
  {
    kicker: '03 · LAUNCH OFFER',
    headline: 'Limited First Batch Now Live',
    subline: 'Free express shipping on all launch weekend orders.',
    bgHex: '#0B1120',
    accentHex: '#1D4ED8',
  },
];

export function VideoStudioPanel({
  initialStartFrameUrl,
  initialPrompt,
  initialClipUrl,
  initialMode,
  onAttachVideoToPost,
  onCaptureFrameToImageEditor,
}: VideoStudioPanelProps) {
  const [mode, setMode] = useState<VideoToolMode>(initialMode || (initialClipUrl ? 'clip_editor' : 'image2video'));
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('9:16');
  const [durationSec, setDurationSec] = useState(6);
  const [cameraMotion, setCameraMotion] = useState<CameraMotionPreset>('zoom-in');
  const [transitionStyle, setTransitionStyle] = useState<FrameTransitionPreset>('crossfade');

  // Frames
  const [startFrameUrl, setStartFrameUrl] = useState(
    initialStartFrameUrl || STUDIO_CREATIVE_LIBRARY[3].url,
  );
  const [endFrameUrl, setEndFrameUrl] = useState(STUDIO_CREATIVE_LIBRARY[0].url);
  const [startImg, setStartImg] = useState<HTMLImageElement | null>(null);
  const [endImg, setEndImg] = useState<HTMLImageElement | null>(null);

  // Motion overlays & Text2Video storyboard
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [overlayHeadline, setOverlayHeadline] = useState('New Season Release');
  const [overlayCta, setOverlayCta] = useState('Shop Launch');
  const [scenes, setScenes] = useState<StoryboardScene[]>(DEFAULT_SCENES);

  // Live Canvas preview playback
  const animCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);

  // Rendering & AI states
  const [aiPlanning, setAiPlanning] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Clip Editor state (for uploaded or rendered video)
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [clipSrc, setClipSrc] = useState<string | null>(null);
  const [clipDuration, setClipDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [clipBrightness, setClipBrightness] = useState(100);
  const [clipContrast, setClipContrast] = useState(100);
  const [clipSaturation, setClipSaturation] = useState(100);
  const [clipOverlayText, setClipOverlayText] = useState('');
  const [exportingClip, setExportingClip] = useState(false);

  useEffect(() => {
    if (initialStartFrameUrl) {
      setStartFrameUrl(initialStartFrameUrl);
    }
  }, [initialStartFrameUrl]);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => {
    if (initialClipUrl) {
      setClipSrc(initialClipUrl);
      setMode('clip_editor');
      setStatusNote('Loaded imported video clip into Clip Editor.');
    }
  }, [initialClipUrl]);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  useEffect(() => {
    let cancelled = false;
    loadImageElement(startFrameUrl)
      .then((img) => {
        if (!cancelled) setStartImg(img);
      })
      .catch(() => {
        if (!cancelled) setStartImg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [startFrameUrl]);

  useEffect(() => {
    let cancelled = false;
    loadImageElement(endFrameUrl)
      .then((img) => {
        if (!cancelled) setEndImg(img);
      })
      .catch(() => {
        if (!cancelled) setEndImg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [endFrameUrl]);

  // Smooth real-time canvas preview loop for Animate / Start-End Frame / Text2Video
  useEffect(() => {
    if (mode === 'clip_editor') return;
    let rafId = 0;
    let lastTime = performance.now();
    let localProgress = progress;

    const renderTick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      if (isPlaying && !rendering) {
        localProgress = (localProgress + dt / Math.max(2, durationSec)) % 1;
        setProgress(localProgress);
      }

      const canvas = animCanvasRef.current;
      if (canvas) {
        const dims = getCanvasDimensions(aspectRatio, 'preview');
        if (canvas.width !== dims.width || canvas.height !== dims.height) {
          canvas.width = dims.width;
          canvas.height = dims.height;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawAnimatedFrame({
            ctx,
            width: dims.width,
            height: dims.height,
            progress: isPlaying ? localProgress : progress,
            mode,
            startImg,
            endImg,
            cameraMotion,
            transitionStyle,
            overlayHeadline,
            overlayCta,
            scenes,
          });
        }
      }

      if (isPlaying && !rendering) {
        rafId = requestAnimationFrame(renderTick);
      }
    };

    rafId = requestAnimationFrame(renderTick);
    return () => cancelAnimationFrame(rafId);
  }, [
    mode,
    aspectRatio,
    durationSec,
    isPlaying,
    rendering,
    progress,
    startImg,
    endImg,
    cameraMotion,
    transitionStyle,
    overlayHeadline,
    overlayCta,
    scenes,
  ]);

  const handleFrameUpload = (target: 'start' | 'end') => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'start') setStartFrameUrl(reader.result);
        else setEndFrameUrl(reader.result);
        setStatusNote(`Loaded ${target === 'start' ? 'Start Frame' : 'End Frame'}: ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVideoFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('video/')) return;
    const url = URL.createObjectURL(file);
    setClipSrc(url);
    setMode('clip_editor');
    setStatusNote(`Loaded video clip: ${file.name}`);
  };

  const handleGenerateAiMotionPlan = async () => {
    if (prompt.trim().length < 3) {
      setErrorMsg('Enter a short creative direction or motion prompt first.');
      return;
    }
    setErrorMsg(null);
    setAiPlanning(true);
    try {
      const startB64 =
        mode !== 'text2video' && startFrameUrl
          ? await imageUrlToBase64DataUrl(startFrameUrl, 640)
          : undefined;
      const endB64 =
        mode === 'image2video' && endFrameUrl
          ? await imageUrlToBase64DataUrl(endFrameUrl, 640)
          : undefined;

      const resp = await fetch('/api/media/ai-motion-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          mode: mode === 'clip_editor' ? 'text2video' : mode,
          startFrameDataUrl: startB64,
          endFrameDataUrl: endB64,
        }),
      });
      const data = (await resp.json()) as MotionPlanResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not generate AI motion plan.');

      setAiSummary(data.summary);
      setCameraMotion(data.cameraMotion);
      setTransitionStyle(data.transitionStyle);
      setDurationSec(data.durationSec);
      if (data.scenes.length > 0) {
        setScenes(data.scenes);
        setOverlayHeadline(data.scenes[0].headline);
      }
      setStatusNote('Applied Gemini motion choreography and storyboard beats.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Motion planning failed.');
    } finally {
      setAiPlanning(false);
    }
  };

  const handleRenderVideo = async () => {
    if (mode === 'clip_editor') return;
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Your browser does not support WebM video rendering via MediaRecorder.');
      return;
    }

    setErrorMsg(null);
    setRendering(true);
    setRenderProgress(0);
    setStatusNote('Rendering real WebM video frames at 30fps...');

    try {
      const dims = getCanvasDimensions(aspectRatio, 'preview');
      const recCanvas = document.createElement('canvas');
      recCanvas.width = dims.width;
      recCanvas.height = dims.height;
      const ctx = recCanvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize video render canvas.');

      const mimeType = getSupportedVideoMimeType();
      const stream = recCanvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 3_500_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      recorder.start();
      const totalMs = durationSec * 1000;
      const startedAt = performance.now();

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - startedAt;
          const p = Math.min(1, elapsed / totalMs);
          setRenderProgress(Math.round(p * 100));
          drawAnimatedFrame({
            ctx,
            width: dims.width,
            height: dims.height,
            progress: p,
            mode,
            startImg,
            endImg,
            cameraMotion,
            transitionStyle,
            overlayHeadline,
            overlayCta,
            scenes,
          });

          if (elapsed < totalMs) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await donePromise;
      const url = URL.createObjectURL(blob);
      setRenderedVideoUrl(url);
      setClipSrc(url);
      setStatusNote(`Rendered ${durationSec}s WebM video (${(blob.size / (1024 * 1024)).toFixed(2)} MB). Ready to attach to Postmaker or edit in Clip Editor.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video rendering failed.');
    } finally {
      setRendering(false);
      setRenderProgress(0);
    }
  };

  // Clip Editor: capture current video frame as PNG to send to Image Editor
  const handleCaptureStillFrame = () => {
    const video = videoElRef.current;
    if (!video || !video.videoWidth) {
      setErrorMsg('Load or render a video first before capturing a frame.');
      return;
    }
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.filter = `brightness(${clipBrightness}%) contrast(${clipContrast}%) saturate(${clipSaturation}%)`;
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const frameDataUrl = c.toDataURL('image/png');
    onCaptureFrameToImageEditor(frameDataUrl);
  };

  // Clip Editor: export trimmed & color-graded WebM clip
  const handleExportEditedClip = async () => {
    const video = videoElRef.current;
    if (!video || !clipSrc || !video.videoWidth) {
      setErrorMsg('Load a video clip first.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Browser MediaRecorder is unavailable.');
      return;
    }

    setExportingClip(true);
    setErrorMsg(null);
    setStatusNote('Recording trimmed & graded video clip...');
    try {
      const c = document.createElement('canvas');
      c.width = Math.min(1080, video.videoWidth);
      c.height = Math.round((c.width / video.videoWidth) * video.videoHeight);
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');

      const mimeType = getSupportedVideoMimeType();
      const stream = c.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 3_500_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      const endPoint = Math.max(trimStart + 0.5, Math.min(trimEnd, clipDuration || trimEnd));
      video.currentTime = trimStart;
      video.playbackRate = playbackRate;
      video.muted = true;
      await video.play();
      recorder.start();

      await new Promise<void>((resolve) => {
        const drawLoop = () => {
          if (video.paused || video.ended || video.currentTime >= endPoint) {
            video.pause();
            resolve();
            return;
          }
          ctx.save();
          ctx.filter = `brightness(${clipBrightness}%) contrast(${clipContrast}%) saturate(${clipSaturation}%)`;
          ctx.drawImage(video, 0, 0, c.width, c.height);
          ctx.restore();

          if (clipOverlayText.trim()) {
            const pad = Math.round(c.width * 0.06);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.fillRect(pad, c.height - pad - 44, c.width - pad * 2, 44);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(clipOverlayText.trim(), c.width / 2, c.height - pad - 16);
          }
          requestAnimationFrame(drawLoop);
        };
        requestAnimationFrame(drawLoop);
      });

      recorder.stop();
      const blob = await done;
      const exportedUrl = URL.createObjectURL(blob);
      setRenderedVideoUrl(exportedUrl);
      setStatusNote(`Exported trimmed clip (${(endPoint - trimStart).toFixed(1)}s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Clip export failed.');
    } finally {
      setExportingClip(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Video Viewport */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {mode === 'clip_editor' ? 'Video Clip Timeline Editor' : 'Motion Render Stage'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'image2video'
                ? 'Start Frame → End Frame motion interpolation with 30fps WebM export'
                : mode === 'animate'
                  ? 'Animate any single still image with cinematic camera motion'
                  : mode === 'text2video'
                    ? 'Multi-scene kinetic social ad video rendered from your brief'
                    : 'Trim In/Out points, adjust speed & grade, or capture a still thumbnail'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {mode !== 'clip_editor' && (
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
                {(['9:16', '1:1', '16:9'] as AspectRatioOption[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors ${
                      aspectRatio === ar
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            )}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Upload Video
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={handleVideoFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Viewport: Canvas Motion Preview OR HTML5 Video Clip Editor */}
        {mode === 'clip_editor' ? (
          <div className="space-y-4">
            <div className="relative bg-slate-950 rounded-xl p-4 flex items-center justify-center min-h-[380px] max-h-[480px] overflow-hidden">
              {clipSrc ? (
                <>
                  <video
                    ref={videoElRef}
                    src={clipSrc}
                    controls
                    muted={muted}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration || 6;
                      setClipDuration(dur);
                      setTrimStart(0);
                      setTrimEnd(Number(dur.toFixed(1)));
                    }}
                    onTimeUpdate={(e) => {
                      if (trimEnd > 0 && e.currentTarget.currentTime >= trimEnd) {
                        e.currentTarget.currentTime = trimStart;
                      }
                    }}
                    style={{
                      filter: `brightness(${clipBrightness}%) contrast(${clipContrast}%) saturate(${clipSaturation}%)`,
                    }}
                    className="max-h-[430px] max-w-full rounded-md"
                  />
                  {clipOverlayText.trim() && (
                    <div className="pointer-events-none absolute bottom-12 inset-x-10 bg-slate-950/75 text-white text-xs font-semibold text-center py-2 px-4 rounded-md">
                      {clipOverlayText}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-12 space-y-3">
                  <Film className="w-8 h-8 text-slate-500 mx-auto" strokeWidth={1.5} />
                  <p className="text-xs text-slate-300">
                    Upload an MP4/WebM video or render an animation in the other tabs to edit it here.
                  </p>
                </div>
              )}
            </div>

            {clipSrc && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleCaptureStillFrame}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capture Frame → Image Editor
                </button>
                <button
                  type="button"
                  onClick={handleExportEditedClip}
                  disabled={exportingClip}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg"
                >
                  {exportingClip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                  {exportingClip ? 'Exporting Clip...' : 'Export Trimmed WebM'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-slate-950 rounded-xl p-4 flex items-center justify-center min-h-[400px] max-h-[500px] overflow-hidden">
              <canvas
                ref={animCanvasRef}
                className="max-h-[460px] max-w-full w-auto h-auto rounded-md"
              />
            </div>

            {/* Scrubber & Render Controls */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={progress}
                onChange={(e) => {
                  setIsPlaying(false);
                  setProgress(Number(e.target.value));
                }}
                aria-label="Timeline scrubber"
                className="flex-1 accent-blue-700"
              />
              <span className="text-xs font-mono text-slate-600 tabular-nums w-16 text-right">
                {(progress * durationSec).toFixed(1)}s / {durationSec}s
              </span>
              <button
                type="button"
                onClick={handleRenderVideo}
                disabled={rendering}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {rendering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Film className="w-3.5 h-3.5" />
                )}
                {rendering ? `Rendering ${renderProgress}%` : 'Render Video'}
              </button>
            </div>
          </div>
        )}

        {/* Rendered Output Preview & Postmaker Attachment */}
        {renderedVideoUrl && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-900">Rendered Video Ready</p>
                <p className="text-[11px] text-slate-500">
                  Play, download, or attach directly to your Instagram/TikTok/YouTube post preview
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={renderedVideoUrl}
                  download={`meridian-video-${Date.now()}.webm`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download WebM
                </a>
                <button
                  type="button"
                  onClick={() => onAttachVideoToPost(renderedVideoUrl, aspectRatio)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Attach to Postmaker
                </button>
              </div>
            </div>
            <video
              src={renderedVideoUrl}
              controls
              loop
              playsInline
              className="w-full max-h-56 rounded-lg bg-slate-950"
            />
          </div>
        )}

        {statusNote && (
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            {statusNote}
          </p>
        )}
        {errorMsg && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Right Video Controls Column */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {/* Video Mode Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'image2video', label: 'Start → End' },
            { id: 'animate', label: 'Animate Img' },
            { id: 'text2video', label: 'Text → Vid' },
            { id: 'clip_editor', label: 'Clip Editor' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id as VideoToolMode);
                setErrorMsg(null);
              }}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Start Frame / End Frame Pickers */}
        {(mode === 'animate' || mode === 'image2video') && (
          <div className="space-y-4">
            <div className={`grid ${mode === 'image2video' ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
              {/* Start Frame */}
              <div className="border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">Start Frame</span>
                  <label className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFrameUpload('start')}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="aspect-[4/3] rounded-md overflow-hidden bg-slate-100">
                  <img
                    src={startFrameUrl}
                    alt="Start frame"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex gap-1.5 overflow-x-auto pt-1">
                  {STUDIO_CREATIVE_LIBRARY.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setStartFrameUrl(a.url)}
                      className={`w-8 h-8 shrink-0 rounded overflow-hidden border ${
                        startFrameUrl === a.url ? 'border-blue-700' : 'border-slate-200'
                      }`}
                    >
                      <img src={a.url} alt={a.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {/* End Frame (image2video only) */}
              {mode === 'image2video' && (
                <div className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">End Frame</span>
                    <label className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFrameUpload('end')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="aspect-[4/3] rounded-md overflow-hidden bg-slate-100">
                    <img
                      src={endFrameUrl}
                      alt="End frame"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pt-1">
                    {STUDIO_CREATIVE_LIBRARY.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setEndFrameUrl(a.url)}
                        className={`w-8 h-8 shrink-0 rounded overflow-hidden border ${
                          endFrameUrl === a.url ? 'border-blue-700' : 'border-slate-200'
                        }`}
                      >
                        <img src={a.url} alt={a.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Motion & Transition Settings */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Camera Motion
                </label>
                <select
                  value={cameraMotion}
                  onChange={(e) => setCameraMotion(e.target.value as CameraMotionPreset)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="zoom-in">Slow Zoom In</option>
                  <option value="zoom-out">Cinematic Pull Out</option>
                  <option value="pan-left">Pan Left → Right</option>
                  <option value="pan-right">Pan Right → Left</option>
                  <option value="drift">Organic Drift</option>
                </select>
              </div>
              {mode === 'image2video' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Frame Transition
                  </label>
                  <select
                    value={transitionStyle}
                    onChange={(e) => setTransitionStyle(e.target.value as FrameTransitionPreset)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="crossfade">Smooth Crossfade</option>
                    <option value="slide-left">Whip Slide</option>
                    <option value="push-up">Vertical Push</option>
                    <option value="iris">Iris Reveal</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Duration
                  </label>
                  <select
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900"
                  >
                    {[3, 4, 6, 8, 10, 12].map((d) => (
                      <option key={d} value={d}>
                        {d} seconds
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {mode === 'image2video' && (
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600">Clip Duration</span>
                  <span className="font-mono text-slate-900 tabular-nums">{durationSec}s</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={10}
                  step={1}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={overlayHeadline}
                onChange={(e) => setOverlayHeadline(e.target.value)}
                placeholder="Kinetic headline overlay"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
              />
              <input
                type="text"
                value={overlayCta}
                onChange={(e) => setOverlayCta(e.target.value)}
                placeholder="CTA button label"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>
        )}

        {/* Gemini AI Motion Director (Shared across Animate, Image2Video, Text2Video) */}
        {mode !== 'clip_editor' && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Gemini AI Motion Director
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {mode === 'text2video'
                  ? 'Generate a 3-scene kinetic ad video storyboard & render to WebM'
                  : 'Let Gemini inspect your frames and direct motion, pacing, and overlay copy'}
              </p>
            </div>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'text2video'
                  ? 'Example: 8-second TikTok launch reel for noise-canceling aluminum headphones with 48h battery and pre-order CTA...'
                  : 'Example: Energetic transition from morning run sneakers into skincare recovery ritual...'
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
            />
            <button
              type="button"
              onClick={handleGenerateAiMotionPlan}
              disabled={aiPlanning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {aiPlanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {aiPlanning ? 'Directing Motion...' : 'Generate AI Motion Plan'}
            </button>
            {aiSummary && (
              <p className="text-xs text-slate-600 leading-relaxed">{aiSummary}</p>
            )}

            {mode === 'text2video' && (
              <div className="space-y-2 pt-2">
                <p className="text-[11px] font-semibold text-slate-700">Storyboard Beats</p>
                {scenes.map((scene, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-lg p-2.5 space-y-1.5"
                  >
                    <input
                      type="text"
                      value={scene.headline}
                      onChange={(e) =>
                        setScenes((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, headline: e.target.value } : s,
                          ),
                        )
                      }
                      className="w-full text-xs font-semibold text-slate-900 border-b border-slate-100 pb-1 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={scene.subline}
                      onChange={(e) =>
                        setScenes((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, subline: e.target.value } : s,
                          ),
                        )
                      }
                      className="w-full text-[11px] text-slate-600 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
              Browser motion rendering works immediately on your free key. For photorealistic generative video (`gemini-omni-1.2-flash`), select a billing-enabled key in Settings → Secrets.
            </p>
          </div>
        )}

        {/* Clip Editor Controls */}
        {mode === 'clip_editor' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600">Trim In</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {trimStart.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.5, clipDuration - 0.5)}
                  step={0.1}
                  value={trimStart}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setTrimStart(next);
                    if (next >= trimEnd) setTrimEnd(Math.min(clipDuration, next + 0.5));
                    if (videoElRef.current) videoElRef.current.currentTime = next;
                  }}
                  className="w-full accent-blue-700"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600">Trim Out</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {trimEnd.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={Math.max(1, clipDuration)}
                  step={0.1}
                  value={trimEnd}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setTrimEnd(Math.max(trimStart + 0.5, next));
                  }}
                  className="w-full accent-blue-700"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs text-slate-600 mb-1">Playback Speed</label>
                <div className="grid grid-cols-5 gap-1 bg-slate-100 p-0.5 rounded-lg">
                  {[0.5, 0.75, 1, 1.25, 1.5].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        setPlaybackRate(rate);
                        if (videoElRef.current) videoElRef.current.playbackRate = rate;
                      }}
                      className={`py-1 text-[11px] font-mono rounded ${
                        playbackRate === rate
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="mt-5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {muted ? 'Muted' : 'Audio'}
              </button>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              {[
                { label: 'Brightness', val: clipBrightness, set: setClipBrightness, min: 60, max: 140 },
                { label: 'Contrast', val: clipContrast, set: setClipContrast, min: 60, max: 140 },
                { label: 'Saturation', val: clipSaturation, set: setClipSaturation, min: 0, max: 180 },
              ].map((g) => (
                <div key={g.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-600">{g.label}</span>
                    <span className="font-mono text-slate-900 tabular-nums">{g.val}%</span>
                  </div>
                  <input
                    type="range"
                    min={g.min}
                    max={g.max}
                    value={g.val}
                    onChange={(e) => g.set(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Lower-Third Caption Overlay
              </label>
              <input
                type="text"
                value={clipOverlayText}
                onChange={(e) => setClipOverlayText(e.target.value)}
                placeholder="Shop now — free shipping this week"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

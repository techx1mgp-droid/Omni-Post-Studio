import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Loader2,
  RotateCcw,
  RotateCw,
  Send,
  Sliders,
  Sparkles,
  Type as TypeIcon,
  Upload,
  Wand2,
} from 'lucide-react';
import { STUDIO_CREATIVE_LIBRARY } from '../../data/demoWorkspace';
import type { AspectRatioOption } from '../../types/studio';
import {
  DEFAULT_IMAGE_EDIT,
  type ImageEditSettings,
  type ImageRestyleResponse,
  type ImageToTextAnalysis,
  type PosterDesignResponse,
} from '../../types/media';
import {
  drawEditedImageToCanvas,
  getCanvasDimensions,
  imageUrlToBase64DataUrl,
  loadImageElement,
  renderPosterDesignToDataUrl,
} from './canvasRenderer';

type ImageToolTab = 'editor' | 'text2image' | 'image2image' | 'image2text';

interface ImageEditorPanelProps {
  initialImageUrl: string;
  initialAspectRatio: AspectRatioOption;
  onApplyImageToPost: (dataUrl: string, aspectRatio: AspectRatioOption) => void;
  onApplyCopyToPost: (copy: {
    title: string;
    hook: string;
    caption: string;
    callToAction: string;
    hashtags: string[];
  }) => void;
  onSendToVideoStudio: (imageDataUrl: string, suggestedPrompt?: string) => void;
}

const COLOR_PRESETS: Array<{ label: string; patch: Partial<ImageEditSettings> }> = [
  {
    label: 'Original',
    patch: { brightness: 100, contrast: 100, saturation: 100, warmth: 0, vignette: 0, tintOpacity: 0 },
  },
  {
    label: 'Studio Crisp',
    patch: { brightness: 105, contrast: 114, saturation: 108, warmth: -4, vignette: 12, tintOpacity: 0 },
  },
  {
    label: 'Warm Editorial',
    patch: { brightness: 104, contrast: 108, saturation: 112, warmth: 24, vignette: 20, tintHex: '#D97706', tintOpacity: 0.08 },
  },
  {
    label: 'High-Contrast Ad',
    patch: { brightness: 102, contrast: 128, saturation: 118, warmth: 4, vignette: 26, tintOpacity: 0 },
  },
  {
    label: 'Noir Mono',
    patch: { brightness: 104, contrast: 126, saturation: 0, warmth: 0, vignette: 35, tintOpacity: 0 },
  },
];

const ASPECT_OPTIONS: AspectRatioOption[] = ['1:1', '4:5', '9:16', '16:9'];

export function ImageEditorPanel({
  initialImageUrl,
  initialAspectRatio,
  onApplyImageToPost,
  onApplyCopyToPost,
  onSendToVideoStudio,
}: ImageEditorPanelProps) {
  const [toolTab, setToolTab] = useState<ImageToolTab>('editor');
  const [sourceUrl, setSourceUrl] = useState(
    initialImageUrl || STUDIO_CREATIVE_LIBRARY[0].url,
  );
  const [settings, setSettings] = useState<ImageEditSettings>({
    ...DEFAULT_IMAGE_EDIT,
    aspectRatio: initialAspectRatio || '4:5',
  });
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Text2Image state
  const [t2iPrompt, setT2iPrompt] = useState('');
  const [t2iLoading, setT2iLoading] = useState(false);
  const [t2iResult, setT2iResult] = useState<PosterDesignResponse | null>(null);

  // Image2Image AI Restyle state
  const [i2iPrompt, setI2iPrompt] = useState('');
  const [i2iLoading, setI2iLoading] = useState(false);
  const [i2iNote, setI2iNote] = useState<string | null>(null);

  // Image2Text Gemini Vision state
  const [i2tHint, setI2tHint] = useState('');
  const [i2tLoading, setI2tLoading] = useState(false);
  const [i2tResult, setI2tResult] = useState<ImageToTextAnalysis | null>(null);

  // Shared feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (initialImageUrl && initialImageUrl !== sourceUrl) {
      setSourceUrl(initialImageUrl);
    }
  }, [initialImageUrl]);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    loadImageElement(sourceUrl)
      .then((img) => {
        if (!cancelled) setLoadedImage(img);
      })
      .catch(() => {
        if (!cancelled) setLoadError('Could not load this image for canvas editing.');
      });
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) return;
    const dims = getCanvasDimensions(settings.aspectRatio, 'preview');
    canvas.width = dims.width;
    canvas.height = dims.height;
    drawEditedImageToCanvas(canvas, loadedImage, settings);
  }, [loadedImage, settings]);

  const exportHighResDataUrl = (): string | null => {
    if (!loadedImage) return null;
    const dims = getCanvasDimensions(settings.aspectRatio, 'export');
    const outCanvas = document.createElement('canvas');
    outCanvas.width = dims.width;
    outCanvas.height = dims.height;
    drawEditedImageToCanvas(outCanvas, loadedImage, settings);
    return outCanvas.toDataURL('image/png');
  };

  const handleUploadImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setFeedback(`Loaded ${file.name} into Image Studio.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPng = () => {
    const dataUrl = exportHighResDataUrl();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `meridian-creative-${Date.now()}.png`;
    a.click();
    setFeedback('Exported high-resolution PNG.');
  };

  const handleApplyToPost = () => {
    const dataUrl = exportHighResDataUrl();
    if (!dataUrl) return;
    onApplyImageToPost(dataUrl, settings.aspectRatio);
    setFeedback('Applied edited visual to your active post in Postmaker.');
  };

  const handleSendToVideo = () => {
    const dataUrl = exportHighResDataUrl();
    if (!dataUrl) return;
    onSendToVideoStudio(dataUrl, i2tResult?.videoMotionPrompt);
  };

  const handleRunText2Image = async () => {
    if (t2iPrompt.trim().length < 4) {
      setErrorMsg('Describe the ad visual or campaign concept first.');
      return;
    }
    setErrorMsg(null);
    setT2iLoading(true);
    try {
      const resp = await fetch('/api/media/ai-poster-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: t2iPrompt, aspectRatio: settings.aspectRatio }),
      });
      const data = (await resp.json()) as PosterDesignResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not generate visual design.');
      setT2iResult(data);
      const renderedPng = renderPosterDesignToDataUrl(data, settings.aspectRatio);
      setSourceUrl(renderedPng);
      setSettings((prev) => ({
        ...DEFAULT_IMAGE_EDIT,
        aspectRatio: prev.aspectRatio,
      }));
      setFeedback('Generated editorial ad visual on canvas. You can refine it or send directly to Postmaker.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Text-to-Image design failed.');
    } finally {
      setT2iLoading(false);
    }
  };

  const handleRunImage2Image = async () => {
    if (i2iPrompt.trim().length < 3) {
      setErrorMsg('Enter an edit or restyle instruction (e.g., "Warm sunset mood with bold launch banner").');
      return;
    }
    setErrorMsg(null);
    setI2iLoading(true);
    try {
      const base64Url = await imageUrlToBase64DataUrl(sourceUrl);
      const resp = await fetch('/api/media/ai-image-restyle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: base64Url, instruction: i2iPrompt }),
      });
      const data = (await resp.json()) as ImageRestyleResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not apply AI restyle.');
      setI2iNote(data.explanation);
      setSettings((prev) => ({
        ...prev,
        brightness: Math.min(150, Math.max(50, Math.round(data.brightness))),
        contrast: Math.min(150, Math.max(50, Math.round(data.contrast))),
        saturation: Math.min(200, Math.max(0, Math.round(data.saturation))),
        warmth: Math.min(50, Math.max(-50, Math.round(data.warmth))),
        vignette: Math.min(80, Math.max(0, Math.round(data.vignette))),
        tintHex: data.tintHex || prev.tintHex,
        tintOpacity: Math.min(0.4, Math.max(0, Number(data.tintOpacity) || 0)),
        headline: data.headline ?? prev.headline,
        subheadline: data.subheadline ?? prev.subheadline,
        ctaLabel: data.ctaLabel ?? prev.ctaLabel,
        textPosition: data.textPosition || prev.textPosition,
        textColor: data.textColor || '#FFFFFF',
        accentColor: data.accentColor || '#1D4ED8',
      }));
      setFeedback('Applied Gemini Vision restyle recipe directly to your image.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image-to-Image restyle failed.');
    } finally {
      setI2iLoading(false);
    }
  };

  const handleRunImage2Text = async () => {
    setErrorMsg(null);
    setI2tLoading(true);
    try {
      const base64Url = await imageUrlToBase64DataUrl(sourceUrl);
      const resp = await fetch('/api/media/image-to-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: base64Url, contextHint: i2tHint }),
      });
      const data = (await resp.json()) as ImageToTextAnalysis & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Image analysis failed.');
      setI2tResult(data);
      setFeedback('Extracted visual breakdown, ad copy, and motion prompts with Gemini Vision.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image-to-Text analysis failed.');
    } finally {
      setI2tLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Canvas Stage */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Canvas Preview</h2>
            <p className="text-xs text-slate-500">
              Non-destructive studio grading, crop framing, and editorial overlays
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
              {ASPECT_OPTIONS.map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, aspectRatio: ar }))}
                  className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors ${
                    settings.aspectRatio === ar
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Upload
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUploadImage}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Live Canvas Viewport */}
        <div className="bg-slate-950 rounded-xl p-4 flex items-center justify-center min-h-[420px] max-h-[540px] overflow-hidden">
          {loadError ? (
            <p className="text-xs text-slate-300">{loadError}</p>
          ) : (
            <canvas
              ref={canvasRef}
              className="max-h-[490px] max-w-full w-auto h-auto rounded-md shadow-sm"
            />
          )}
        </div>

        {/* Source Asset Quick Picker */}
        <div>
          <p className="text-xs font-medium text-slate-700 mb-2">Studio Source Assets</p>
          <div className="grid grid-cols-5 gap-2.5">
            {STUDIO_CREATIVE_LIBRARY.map((asset) => {
              const active = sourceUrl === asset.url;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    setSourceUrl(asset.url);
                    setSettings((s) => ({ ...s, aspectRatio: asset.aspectRatio }));
                  }}
                  title={asset.label}
                  className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                    active ? 'border-blue-700' : 'border-transparent hover:border-slate-300'
                  }`}
                >
                  <img
                    src={asset.url}
                    alt={asset.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Stage Action Footer */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={handleSendToVideo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              Animate Frame
            </button>
          </div>
          <button
            type="button"
            onClick={handleApplyToPost}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Use in Postmaker
          </button>
        </div>

        {feedback && (
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            {feedback}
          </p>
        )}
        {errorMsg && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Right Tools Panel */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {/* Sub-Tool Segmented Bar */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'editor', label: 'Edit' },
            { id: 'text2image', label: 'Text → Img' },
            { id: 'image2image', label: 'Img → Img' },
            { id: 'image2text', label: 'Img → Text' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setToolTab(tab.id as ImageToolTab);
                setErrorMsg(null);
              }}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                toolTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 1. Manual Canvas Editor */}
        {toolTab === 'editor' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Sliders className="w-3.5 h-3.5 text-slate-500" />
                Color & Framing
              </span>
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({ ...DEFAULT_IMAGE_EDIT, aspectRatio: prev.aspectRatio }))
                }
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap gap-1.5">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, ...preset.patch }))}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Sliders */}
            <div className="space-y-3">
              {[
                { key: 'brightness' as const, label: 'Exposure', min: 50, max: 150, suffix: '%' },
                { key: 'contrast' as const, label: 'Contrast', min: 50, max: 150, suffix: '%' },
                { key: 'saturation' as const, label: 'Saturation', min: 0, max: 200, suffix: '%' },
                { key: 'warmth' as const, label: 'Warmth', min: -50, max: 50, suffix: '' },
                { key: 'vignette' as const, label: 'Vignette', min: 0, max: 80, suffix: '%' },
                { key: 'zoom' as const, label: 'Crop Zoom', min: 1, max: 2, step: 0.05, suffix: 'x' },
              ].map((ctrl) => (
                <div key={ctrl.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-600">{ctrl.label}</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {ctrl.key === 'zoom'
                        ? settings.zoom.toFixed(2)
                        : settings[ctrl.key]}
                      {ctrl.suffix}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step ?? 1}
                    value={settings[ctrl.key]}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, [ctrl.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-700"
                  />
                </div>
              ))}
            </div>

            {/* Transform buttons */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({ ...s, rotation: (s.rotation + 90) % 360 }))
                }
                className="inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Rotate
              </button>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, flipH: !s.flipH }))}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium border rounded-lg ${
                  settings.flipH
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Flip H
              </button>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, flipV: !s.flipV }))}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium border rounded-lg ${
                  settings.flipV
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                Flip V
              </button>
            </div>

            {/* Ad Typography Overlay */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <TypeIcon className="w-3.5 h-3.5 text-slate-500" />
                  Ad Typography Overlay
                </span>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                  {(['top', 'center', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, textPosition: pos }))}
                      className={`px-2 py-0.5 text-[11px] capitalize rounded ${
                        settings.textPosition === pos
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.headline}
                onChange={(e) => setSettings((s) => ({ ...s, headline: e.target.value }))}
                placeholder="Overlay headline (optional)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
              />
              <input
                type="text"
                value={settings.subheadline}
                onChange={(e) => setSettings((s) => ({ ...s, subheadline: e.target.value }))}
                placeholder="Supporting offer line (optional)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={settings.ctaLabel}
                  onChange={(e) => setSettings((s) => ({ ...s, ctaLabel: e.target.value }))}
                  placeholder="CTA button text"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
                />
                <div className="flex items-center justify-between border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-600">
                  <span>Accent</span>
                  <input
                    type="color"
                    value={settings.accentColor}
                    onChange={(e) => setSettings((s) => ({ ...s, accentColor: e.target.value }))}
                    className="w-6 h-5 cursor-pointer border-0 bg-transparent"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. Text-to-Image (Gemini Editorial Poster Engine) */}
        {toolTab === 'text2image' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Text → Image Creative Generator
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Gemini Art Director (`gemini-4-hydrogen`) composes custom editorial ad graphics and typography directly onto your high-res canvas.
              </p>
            </div>

            <textarea
              rows={4}
              value={t2iPrompt}
              onChange={(e) => setT2iPrompt(e.target.value)}
              placeholder="Example: Minimalist midnight navy ad poster for a titanium mechanical watch launch, crisp typography, 48-hour collector waitlist CTA..."
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-blue-700"
            />

            <button
              type="button"
              onClick={handleRunText2Image}
              disabled={t2iLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {t2iLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {t2iLoading ? 'Designing Visual...' : 'Generate Ad Visual'}
            </button>

            {t2iResult && (
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                <p className="font-semibold text-slate-900">Art Direction Applied</p>
                <p className="text-slate-600 leading-relaxed">{t2iResult.explanation}</p>
                <p className="text-[11px] font-mono text-slate-500">
                  Layout: {t2iResult.layoutStyle} · Motif: {t2iResult.motif}
                </p>
              </div>
            )}

            <p className="text-[11px] text-slate-500 pt-3 border-t border-slate-100 leading-relaxed">
              Tip: Editorial graphic generation runs on your free Gemini key. For photorealistic pixel synthesis (`gemini-3.1-flash-lite-image` / `gemini-nano-banana-3`), select a billing-enabled key in Settings → Secrets.
            </p>
          </div>
        )}

        {/* 3. Image-to-Image (Gemini Vision AI Restyle) */}
        {toolTab === 'image2image' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Image → Image AI Restyler
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Gemini Vision inspects your current picture and applies tailored color grading, atmospheric lighting tint, vignette, and campaign overlays from plain English.
              </p>
            </div>

            <textarea
              rows={3}
              value={i2iPrompt}
              onChange={(e) => setI2iPrompt(e.target.value)}
              placeholder="Example: Make this feel like a moody golden-hour luxury magazine spread with a subtle bottom 'Limited Drop' headline and Shop Now button..."
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-blue-700"
            />

            <div className="flex flex-wrap gap-1.5">
              {[
                'Warm golden-hour editorial film look',
                'High-contrast black and white luxury ad with Shop Now CTA',
                'Crisp Nordic daylight studio grade',
                'Dramatic moody vignette with Winter Launch headline',
              ].map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => setI2iPrompt(quick)}
                  className="text-left px-2.5 py-1 text-[11px] text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md"
                >
                  {quick}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRunImage2Image}
              disabled={i2iLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {i2iLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              {i2iLoading ? 'Analyzing & Restyling...' : 'Restyle Image with Gemini'}
            </button>

            {i2iNote && (
              <div className="pt-3 border-t border-slate-100 text-xs">
                <p className="font-semibold text-slate-900">Applied Look</p>
                <p className="text-slate-600 mt-1 leading-relaxed">{i2iNote}</p>
              </div>
            )}
          </div>
        )}

        {/* 4. Image-to-Text (Live Gemini Vision Analysis) */}
        {toolTab === 'image2text' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Image → Text Vision Analyzer
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Extract scene descriptions, color palettes, accessibility alt text, conversion-ready social copy, and video motion prompts directly from your image.
              </p>
            </div>

            <input
              type="text"
              value={i2tHint}
              onChange={(e) => setI2tHint(e.target.value)}
              placeholder="Optional offer context (e.g. 25% off holiday bundle)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
            />

            <button
              type="button"
              onClick={handleRunImage2Text}
              disabled={i2tLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {i2tLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {i2tLoading ? 'Inspecting Image...' : 'Analyze Image with Gemini'}
            </button>

            {i2tResult && (
              <div className="pt-4 border-t border-slate-100 space-y-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">Visual Breakdown · {i2tResult.mood}</p>
                  <p className="text-slate-600 mt-1 leading-relaxed">{i2tResult.sceneSummary}</p>
                  <div className="flex items-center gap-2 mt-2">
                    {i2tResult.dominantColors.map((hex) => (
                      <span key={hex} className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
                        <span
                          className="w-3 h-3 rounded-xs border border-slate-200"
                          style={{ backgroundColor: hex }}
                        />
                        {hex}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-900">Generated Ad Copy</p>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCopyToPost({
                          title: i2tResult.suggestedTitle,
                          hook: i2tResult.suggestedHook,
                          caption: i2tResult.suggestedCaption,
                          callToAction: i2tResult.suggestedCta,
                          hashtags: i2tResult.hashtags,
                        });
                        setFeedback('Sent extracted copy & hashtags to Postmaker Studio.');
                      }}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800"
                    >
                      Apply Copy to Post →
                    </button>
                  </div>
                  <p className="font-medium text-slate-900">{i2tResult.suggestedHook}</p>
                  <p className="text-slate-600 leading-relaxed">{i2tResult.suggestedCaption}</p>
                  <p className="text-blue-700">
                    {i2tResult.hashtags.map((h) => `#${h}`).join(' ')}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-900">Engineered Video Motion Prompt</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(i2tResult.videoMotionPrompt);
                          setCopiedPrompt(true);
                          window.setTimeout(() => setCopiedPrompt(false), 1600);
                        }}
                        className="text-slate-500 hover:text-slate-900"
                        title="Copy prompt"
                      >
                        {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={handleSendToVideo}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800"
                      >
                        Animate →
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{i2tResult.videoMotionPrompt}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

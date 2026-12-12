import type { AspectRatioOption } from '../../types/studio';
import type {
  CameraMotionPreset,
  FrameTransitionPreset,
  ImageEditSettings,
  PosterDesignResponse,
  StoryboardScene,
} from '../../types/media';

export function getCanvasDimensions(
  aspectRatio: AspectRatioOption,
  scale: 'preview' | 'export' = 'export',
): { width: number; height: number } {
  const base = scale === 'export' ? 1080 : 720;
  switch (aspectRatio) {
    case '1:1':
      return { width: base, height: base };
    case '4:5':
      return { width: base, height: Math.round(base * 1.25) };
    case '9:16':
      return { width: Math.round(base * 0.5625), height: base };
    case '16:9':
      return { width: base, height: Math.round(base * 0.5625) };
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image source onto canvas.'));
    img.src = src;
  });
}

export async function imageUrlToBase64DataUrl(src: string, maxSide = 960): Promise<string> {
  if (src.startsWith('data:image/')) {
    return src;
  }
  const img = await loadImageElement(src);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 800) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.88);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!clean) return `rgba(29, 78, 216, ${alpha})`;
  const r = parseInt(clean[1], 16);
  const g = parseInt(clean[2], 16);
  const b = parseInt(clean[3], 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  zoom = 1,
  panX = 0,
  panY = 0,
): void {
  const imgRatio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
  const canvasRatio = width / height;
  let drawW = width;
  let drawH = height;
  if (imgRatio > canvasRatio) {
    drawH = height * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = width * zoom;
    drawH = drawW / imgRatio;
  }
  const x = (width - drawW) / 2 + panX;
  const y = (height - drawH) / 2 + panY;
  ctx.drawImage(img, x, y, drawW, drawH);
}

export function drawEditedImageToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  settings: ImageEditSettings,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  ctx.save();
  const sepiaWarmth = settings.warmth > 0 ? settings.warmth * 0.6 : 0;
  const hueShift = settings.warmth < 0 ? settings.warmth * 0.45 : 0;
  ctx.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%) sepia(${sepiaWarmth}%) hue-rotate(${hueShift}deg)`;

  ctx.translate(width / 2, height / 2);
  ctx.rotate((settings.rotation * Math.PI) / 180);
  ctx.scale(settings.flipH ? -1 : 1, settings.flipV ? -1 : 1);
  ctx.translate(-width / 2, -height / 2);

  drawCoverImage(ctx, img, width, height, settings.zoom);
  ctx.restore();

  // Optional atmospheric color tint
  if (settings.tintOpacity > 0.005) {
    ctx.save();
    ctx.fillStyle = hexToRgba(settings.tintHex, Math.min(0.45, settings.tintOpacity));
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Optional studio vignette
  if (settings.vignette > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(10,14,24,${Math.min(0.85, settings.vignette / 100)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Optional Editorial Text & CTA Overlay
  const hasOverlay =
    Boolean(settings.headline.trim()) ||
    Boolean(settings.subheadline.trim()) ||
    Boolean(settings.ctaLabel.trim());

  if (hasOverlay) {
    ctx.save();
    const padX = Math.round(width * 0.075);
    const padY = Math.round(height * 0.08);
    const maxTextW = width - padX * 2;

    // Measured contrast scrim
    const scrimGrad =
      settings.textPosition === 'top'
        ? ctx.createLinearGradient(0, 0, 0, height * 0.55)
        : settings.textPosition === 'center'
          ? ctx.createLinearGradient(0, height * 0.2, 0, height * 0.8)
          : ctx.createLinearGradient(0, height * 0.42, 0, height);

    if (settings.textPosition === 'center') {
      scrimGrad.addColorStop(0, 'rgba(15, 23, 42, 0.12)');
      scrimGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.72)');
      scrimGrad.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
    } else if (settings.textPosition === 'top') {
      scrimGrad.addColorStop(0, 'rgba(15, 23, 42, 0.82)');
      scrimGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    } else {
      scrimGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
      scrimGrad.addColorStop(1, 'rgba(15, 23, 42, 0.84)');
    }
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, 0, width, height);

    const headlineSize = Math.round(width * 0.062);
    const subSize = Math.round(width * 0.032);
    const ctaSize = Math.round(width * 0.028);

    ctx.font = `700 ${headlineSize}px "Bricolage Grotesque", sans-serif`;
    const headLines = settings.headline.trim()
      ? wrapLines(ctx, settings.headline, maxTextW, 3)
      : [];

    ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
    const subLines = settings.subheadline.trim()
      ? wrapLines(ctx, settings.subheadline, maxTextW, 2)
      : [];

    const totalBlockH =
      headLines.length * (headlineSize * 1.15) +
      (subLines.length > 0 ? subLines.length * (subSize * 1.35) + 14 : 0) +
      (settings.ctaLabel.trim() ? ctaSize * 2.4 + 20 : 0);

    let yCursor =
      settings.textPosition === 'top'
        ? padY + headlineSize
        : settings.textPosition === 'center'
          ? (height - totalBlockH) / 2 + headlineSize
          : height - padY - totalBlockH + headlineSize;

    ctx.fillStyle = settings.textColor || '#FFFFFF';
    ctx.textBaseline = 'alphabetic';

    if (headLines.length > 0) {
      ctx.font = `700 ${headlineSize}px "Bricolage Grotesque", sans-serif`;
      for (const line of headLines) {
        ctx.fillText(line, padX, yCursor);
        yCursor += headlineSize * 1.15;
      }
    }

    if (subLines.length > 0) {
      yCursor += 6;
      ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = hexToRgba(settings.textColor || '#FFFFFF', 0.9);
      for (const line of subLines) {
        ctx.fillText(line, padX, yCursor);
        yCursor += subSize * 1.35;
      }
    }

    if (settings.ctaLabel.trim()) {
      yCursor += 18;
      ctx.font = `600 ${ctaSize}px "Plus Jakarta Sans", sans-serif`;
      const label = settings.ctaLabel.trim();
      const btnW = ctx.measureText(label).width + ctaSize * 2.2;
      const btnH = ctaSize * 2.15;
      ctx.fillStyle = settings.accentColor || '#1D4ED8';
      ctx.beginPath();
      ctx.roundRect(padX, yCursor - ctaSize * 1.3, btnW, btnH, 10);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, padX + ctaSize * 1.1, yCursor + ctaSize * 0.12);
    }

    ctx.restore();
  }
}

export function renderPosterDesignToDataUrl(
  recipe: PosterDesignResponse,
  aspectRatio: AspectRatioOption,
): string {
  const { width, height } = getCanvasDimensions(aspectRatio, 'export');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Rich directional gradient background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, recipe.bgStartHex || '#0F172A');
  bg.addColorStop(0.55, recipe.bgMidHex || '#1E293B');
  bg.addColorStop(1, recipe.bgEndHex || '#0B1120');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Architectural geometric motif
  ctx.save();
  ctx.strokeStyle = hexToRgba(recipe.accentHex || '#3B82F6', 0.25);
  ctx.fillStyle = hexToRgba(recipe.accentHex || '#3B82F6', 0.12);
  ctx.lineWidth = 2;

  if (recipe.motif === 'rings') {
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.arc(width * 0.78, height * 0.26, i * width * 0.11, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (recipe.motif === 'grid') {
    const step = Math.round(width / 10);
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (recipe.motif === 'waves') {
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      const baseY = height * (0.2 + i * 0.13);
      ctx.moveTo(0, baseY);
      ctx.bezierCurveTo(width * 0.35, baseY - 70, width * 0.65, baseY + 70, width, baseY);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.arc(width * 0.82, height * 0.22, width * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crisp frame line for minimal-frame
  const pad = Math.round(width * 0.09);
  if (recipe.layoutStyle === 'minimal-frame') {
    ctx.strokeStyle = hexToRgba(recipe.textHex || '#FFFFFF', 0.24);
    ctx.lineWidth = 2;
    ctx.strokeRect(pad * 0.55, pad * 0.55, width - pad * 1.1, height - pad * 1.1);
  }

  // Editorial typography block
  const centered = recipe.layoutStyle === 'centered-bold';
  const maxTextW = width - pad * 2;
  ctx.textAlign = centered ? 'center' : 'left';
  const anchorX = centered ? width / 2 : pad;

  const kickerSize = Math.round(width * 0.026);
  const headSize = Math.round(width * 0.076);
  const subSize = Math.round(width * 0.034);
  const ctaSize = Math.round(width * 0.028);

  let y = height * (centered ? 0.34 : 0.44);

  // Kicker
  if (recipe.kicker) {
    ctx.font = `600 ${kickerSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = recipe.accentHex || '#60A5FA';
    ctx.fillText(recipe.kicker.toUpperCase(), anchorX, y);
    y += headSize * 1.05;
  }

  // Headline
  ctx.font = `700 ${headSize}px "Bricolage Grotesque", sans-serif`;
  ctx.fillStyle = recipe.textHex || '#FFFFFF';
  const headLines = wrapLines(ctx, recipe.headline || 'Campaign Launch', maxTextW, 3);
  for (const line of headLines) {
    ctx.fillText(line, anchorX, y);
    y += headSize * 1.12;
  }

  // Subheadline
  if (recipe.subheadline) {
    y += 12;
    ctx.font = `400 ${subSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = hexToRgba(recipe.textHex || '#FFFFFF', 0.84);
    const subLines = wrapLines(ctx, recipe.subheadline, maxTextW, 3);
    for (const line of subLines) {
      ctx.fillText(line, anchorX, y);
      y += subSize * 1.4;
    }
  }

  // CTA Button
  if (recipe.ctaLabel) {
    y += 28;
    ctx.font = `600 ${ctaSize}px "Plus Jakarta Sans", sans-serif`;
    const btnW = ctx.measureText(recipe.ctaLabel).width + ctaSize * 2.4;
    const btnH = ctaSize * 2.25;
    const btnX = centered ? (width - btnW) / 2 : pad;
    ctx.fillStyle = recipe.accentHex || '#1D4ED8';
    ctx.beginPath();
    ctx.roundRect(btnX, y - ctaSize * 1.35, btnW, btnH, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(recipe.ctaLabel, btnX + btnW / 2, y + ctaSize * 0.14);
  }

  return canvas.toDataURL('image/png');
}

export function drawAnimatedFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  progress: number; // 0..1
  mode: 'animate' | 'image2video' | 'text2video';
  startImg: HTMLImageElement | null;
  endImg: HTMLImageElement | null;
  cameraMotion: CameraMotionPreset;
  transitionStyle: FrameTransitionPreset;
  overlayHeadline: string;
  overlayCta: string;
  scenes: StoryboardScene[];
}): void {
  const {
    ctx,
    width,
    height,
    progress,
    mode,
    startImg,
    endImg,
    cameraMotion,
    transitionStyle,
    overlayHeadline,
    overlayCta,
    scenes,
  } = params;

  const t = Math.min(1, Math.max(0, progress));
  // Smooth ease-in-out cubic
  const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  ctx.clearRect(0, 0, width, height);

  if (mode === 'text2video') {
    const activeScenes =
      scenes.length > 0
        ? scenes
        : [
            {
              kicker: 'MERIDIAN AD STUDIO',
              headline: overlayHeadline || 'Launch Your Campaign',
              subline: 'Multi-channel creative motion built for Reels, TikTok, and Shorts.',
              bgHex: '#0F172A',
              accentHex: '#2563EB',
            },
          ];

    const rawIndex = Math.min(activeScenes.length - 1, Math.floor(t * activeScenes.length));
    const localT = t * activeScenes.length - rawIndex;
    const scene = activeScenes[rawIndex];

    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, scene.bgHex || '#0F172A');
    grad.addColorStop(1, '#090D16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle animated orbital accent ring
    ctx.save();
    ctx.strokeStyle = hexToRgba(scene.accentHex || '#2563EB', 0.3);
    ctx.lineWidth = 2;
    const ringRadius = width * (0.28 + localT * 0.16);
    ctx.beginPath();
    ctx.arc(width * (0.75 - localT * 0.08), height * 0.28, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Kinetic text entrance
    const alpha = Math.min(1, localT * 4) * Math.min(1, (1 - localT) * 5 + 0.15);
    const slideY = (1 - Math.min(1, localT * 3.5)) * 28;
    const pad = Math.round(width * 0.09);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = 'left';

    const kickerSize = Math.round(width * 0.028);
    const headSize = Math.round(width * 0.072);
    const subSize = Math.round(width * 0.034);

    let y = height * 0.42 + slideY;
    ctx.font = `600 ${kickerSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = scene.accentHex || '#60A5FA';
    ctx.fillText((scene.kicker || '').toUpperCase(), pad, y);

    y += headSize * 1.1;
    ctx.font = `700 ${headSize}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    for (const line of wrapLines(ctx, scene.headline || '', width - pad * 2, 3)) {
      ctx.fillText(line, pad, y);
      y += headSize * 1.12;
    }

    y += 10;
    ctx.font = `400 ${subSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.84)';
    for (const line of wrapLines(ctx, scene.subline || '', width - pad * 2, 3)) {
      ctx.fillText(line, pad, y);
      y += subSize * 1.38;
    }

    if (rawIndex === activeScenes.length - 1 && overlayCta.trim()) {
      y += 22;
      const ctaSize = Math.round(width * 0.03);
      ctx.font = `600 ${ctaSize}px "Plus Jakarta Sans", sans-serif`;
      const btnW = ctx.measureText(overlayCta.trim()).width + ctaSize * 2.2;
      const btnH = ctaSize * 2.2;
      ctx.fillStyle = scene.accentHex || '#2563EB';
      ctx.beginPath();
      ctx.roundRect(pad, y - ctaSize * 1.3, btnW, btnH, 10);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(overlayCta.trim(), pad + ctaSize * 1.1, y + ctaSize * 0.12);
    }
    ctx.restore();

    // Progress bar along bottom edge
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, height - 5, width, 5);
    ctx.fillStyle = scene.accentHex || '#3B82F6';
    ctx.fillRect(0, height - 5, width * t, 5);
    return;
  }

  // Animate Image or Start Frame -> End Frame interpolation
  const computeMotion = (progressVal: number) => {
    switch (cameraMotion) {
      case 'zoom-in':
        return { zoom: 1.02 + progressVal * 0.18, panX: 0, panY: 0 };
      case 'zoom-out':
        return { zoom: 1.2 - progressVal * 0.18, panX: 0, panY: 0 };
      case 'pan-left':
        return { zoom: 1.18, panX: (0.5 - progressVal) * width * 0.14, panY: 0 };
      case 'pan-right':
        return { zoom: 1.18, panX: (progressVal - 0.5) * width * 0.14, panY: 0 };
      case 'drift':
        return {
          zoom: 1.08 + Math.sin(progressVal * Math.PI) * 0.09,
          panX: Math.sin(progressVal * Math.PI * 2) * width * 0.035,
          panY: Math.cos(progressVal * Math.PI) * height * 0.025,
        };
    }
  };

  if (startImg) {
    const m1 = computeMotion(ease);
    ctx.save();
    drawCoverImage(ctx, startImg, width, height, m1.zoom, m1.panX, m1.panY);
    ctx.restore();
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, width, height);
  }

  // Blend End Frame if in image2video mode and endImg exists
  if (mode === 'image2video' && endImg) {
    // Transition window between 28% and 78% of timeline so both start & end frames breathe
    const transT = Math.min(1, Math.max(0, (t - 0.25) / 0.52));
    const transEase =
      transT < 0.5 ? 4 * transT * transT * transT : 1 - Math.pow(-2 * transT + 2, 3) / 2;

    if (transEase > 0) {
      const m2 = computeMotion(Math.min(1, transEase * 0.9 + 0.1));
      ctx.save();
      if (transitionStyle === 'crossfade') {
        ctx.globalAlpha = transEase;
        drawCoverImage(ctx, endImg, width, height, m2.zoom, m2.panX, m2.panY);
      } else if (transitionStyle === 'slide-left') {
        ctx.translate((1 - transEase) * width, 0);
        drawCoverImage(ctx, endImg, width, height, m2.zoom, m2.panX, m2.panY);
      } else if (transitionStyle === 'push-up') {
        ctx.translate(0, (1 - transEase) * height);
        drawCoverImage(ctx, endImg, width, height, m2.zoom, m2.panX, m2.panY);
      } else {
        // Iris reveal
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, Math.hypot(width, height) * 0.65 * transEase, 0, Math.PI * 2);
        ctx.clip();
        drawCoverImage(ctx, endImg, width, height, m2.zoom, m2.panX, m2.panY);
      }
      ctx.restore();
    }
  }

  // Kinetic Lower-Third Ad Overlay
  if (overlayHeadline.trim() || overlayCta.trim()) {
    ctx.save();
    const scrim = ctx.createLinearGradient(0, height * 0.55, 0, height);
    scrim.addColorStop(0, 'rgba(15, 23, 42, 0)');
    scrim.addColorStop(1, 'rgba(15, 23, 42, 0.82)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height * 0.55, width, height * 0.45);

    const pad = Math.round(width * 0.075);
    const enterAlpha = Math.min(1, t * 4);
    ctx.globalAlpha = enterAlpha;
    const headSize = Math.round(width * 0.056);
    const ctaSize = Math.round(width * 0.028);

    let y = height - pad - (overlayCta.trim() ? ctaSize * 2.8 : 0);
    if (overlayHeadline.trim()) {
      ctx.font = `700 ${headSize}px "Bricolage Grotesque", sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      const lines = wrapLines(ctx, overlayHeadline, width - pad * 2, 2);
      y -= (lines.length - 1) * headSize * 1.15;
      for (const line of lines) {
        ctx.fillText(line, pad, y);
        y += headSize * 1.15;
      }
    }

    if (overlayCta.trim()) {
      const btnY = height - pad - ctaSize * 2.1;
      ctx.font = `600 ${ctaSize}px "Plus Jakarta Sans", sans-serif`;
      const btnW = ctx.measureText(overlayCta.trim()).width + ctaSize * 2.2;
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.roundRect(pad, btnY, btnW, ctaSize * 2.1, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(overlayCta.trim(), pad + ctaSize * 1.1, btnY + ctaSize * 1.38);
    }
    ctx.restore();
  }
}

export function getSupportedVideoMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return 'video/webm';
}

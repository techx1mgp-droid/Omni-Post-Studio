import { GoogleGenAI, Type } from '@google/genai';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in AI Studio under Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function parseDataUrlImage(dataUrl: string): { mimeType: string; data: string } {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Image must be a valid base64 JPEG, PNG, or WebP data URL.');
  }
  const mimeType = match[1];
  const data = match[2];
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    throw new Error('Unsupported image MIME type. Use JPEG, PNG, or WebP.');
  }
  if (data.length > 10_000_000) {
    throw new Error('Image exceeds the 7 MB upload limit.');
  }
  return { mimeType, data };
}

export interface ImageToTextResult {
  sceneSummary: string;
  mood: string;
  altText: string;
  dominantColors: string[];
  suggestedTitle: string;
  suggestedHook: string;
  suggestedCaption: string;
  suggestedCta: string;
  hashtags: string[];
  imagePrompt: string;
  videoMotionPrompt: string;
}

export interface ImageRestyleRecipe {
  explanation: string;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  vignette: number;
  tintHex: string;
  tintOpacity: number;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  textPosition: 'top' | 'center' | 'bottom';
  textColor: string;
  accentColor: string;
}

export interface PosterDesignRecipe {
  explanation: string;
  bgStartHex: string;
  bgMidHex: string;
  bgEndHex: string;
  accentHex: string;
  textHex: string;
  kicker: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  layoutStyle: 'editorial-split' | 'centered-bold' | 'minimal-frame' | 'diagonal-kinetic';
  motif: 'rings' | 'grid' | 'waves' | 'sunburst';
}

export interface MotionPlanRecipe {
  summary: string;
  cameraMotion: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'drift';
  transitionStyle: 'crossfade' | 'slide-left' | 'push-up' | 'iris';
  durationSec: number;
  scenes: Array<{
    kicker: string;
    headline: string;
    subline: string;
    bgHex: string;
    accentHex: string;
  }>;
}

export async function analyzeImageToText(params: {
  imageDataUrl: string;
  contextHint?: string;
}): Promise<ImageToTextResult> {
  const ai = getGeminiClient();
  const { mimeType, data } = parseDataUrlImage(params.imageDataUrl);
  const hint = params.contextHint?.trim().slice(0, 300) || '';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        { inlineData: { mimeType, data } },
        {
          text: `Analyze this visual creative for a multi-channel social media ad campaign (Instagram, TikTok, Facebook, YouTube).${hint ? ` Extra context: ${hint}` : ''}
Provide a precise visual breakdown, accessibility alt text, hex color palette, conversion-ready post copy, an engineered text-to-image recreation prompt, and a cinematic image-to-video motion prompt.`,
        },
      ],
    },
    config: {
      systemInstruction:
        'You are a senior creative director and visual analyst. Be concrete, grounded strictly in what is visible in the image, and produce crisp ad copy.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sceneSummary: { type: Type.STRING, description: '2-sentence description of subject, composition, and lighting.' },
          mood: { type: Type.STRING, description: '3-5 word mood & aesthetic classification.' },
          altText: { type: Type.STRING, description: 'Concise screen-reader accessibility description.' },
          dominantColors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '4 hex colors extracted from the image (e.g. #1E293B).',
          },
          suggestedTitle: { type: Type.STRING, description: 'Short campaign post title.' },
          suggestedHook: { type: Type.STRING, description: 'Opening scroll-stopper line.' },
          suggestedCaption: { type: Type.STRING, description: '2-3 sentence social ad caption.' },
          suggestedCta: { type: Type.STRING, description: 'Short CTA button label.' },
          hashtags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '6-8 lowercase hashtags without #.',
          },
          imagePrompt: { type: Type.STRING, description: 'Detailed text-to-image prompt describing this shot.' },
          videoMotionPrompt: { type: Type.STRING, description: 'Cinematic 6-second camera & motion prompt to animate this frame.' },
        },
        required: [
          'sceneSummary',
          'mood',
          'altText',
          'dominantColors',
          'suggestedTitle',
          'suggestedHook',
          'suggestedCaption',
          'suggestedCta',
          'hashtags',
          'imagePrompt',
          'videoMotionPrompt',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Gemini returned an empty image analysis.');
  const parsed = JSON.parse(text) as ImageToTextResult;
  return {
    ...parsed,
    hashtags: Array.isArray(parsed.hashtags)
      ? parsed.hashtags.map((h) => String(h).replace(/^#/, '').trim()).filter(Boolean).slice(0, 12)
      : [],
    dominantColors: Array.isArray(parsed.dominantColors)
      ? parsed.dominantColors.slice(0, 5)
      : ['#0F172A', '#334155', '#CBD5E1', '#F8FAFC'],
  };
}

export async function generateImageRestyleRecipe(params: {
  imageDataUrl: string;
  instruction: string;
}): Promise<ImageRestyleRecipe> {
  const ai = getGeminiClient();
  const { mimeType, data } = parseDataUrlImage(params.imageDataUrl);
  const instruction = params.instruction.trim().slice(0, 400);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        { inlineData: { mimeType, data } },
        {
          text: `The user wants to transform/restyle this image for a social ad with this instruction: "${instruction}".
Return exact non-destructive color grading sliders, atmospheric tint, and optional editorial overlay typography to achieve the requested look on a canvas editor.`,
        },
      ],
    },
    config: {
      systemInstruction:
        'You are a colorist and art director. Choose tasteful numeric color grading values (brightness 75-135, contrast 80-145, saturation 0-165, warmth -40 to 45, vignette 0-70, tintOpacity 0-0.32). Only include headline/subheadline/ctaLabel if the user asked for text/ad graphics or poster styling; otherwise return empty strings for them.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          explanation: { type: Type.STRING, description: '1-sentence summary of the visual transformation applied.' },
          brightness: { type: Type.NUMBER },
          contrast: { type: Type.NUMBER },
          saturation: { type: Type.NUMBER },
          warmth: { type: Type.NUMBER },
          vignette: { type: Type.NUMBER },
          tintHex: { type: Type.STRING, description: 'Valid 6-digit hex color like #1D4ED8.' },
          tintOpacity: { type: Type.NUMBER, description: '0 to 0.35.' },
          headline: { type: Type.STRING },
          subheadline: { type: Type.STRING },
          ctaLabel: { type: Type.STRING },
          textPosition: { type: Type.STRING, enum: ['top', 'center', 'bottom'] },
          textColor: { type: Type.STRING, description: 'Hex color for overlay text.' },
          accentColor: { type: Type.STRING, description: 'Hex color for CTA badge.' },
        },
        required: [
          'explanation',
          'brightness',
          'contrast',
          'saturation',
          'warmth',
          'vignette',
          'tintHex',
          'tintOpacity',
          'headline',
          'subheadline',
          'ctaLabel',
          'textPosition',
          'textColor',
          'accentColor',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Gemini returned an empty restyle recipe.');
  return JSON.parse(text) as ImageRestyleRecipe;
}

export async function generatePosterDesignRecipe(params: {
  prompt: string;
  aspectRatio: string;
}): Promise<PosterDesignRecipe> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Design a high-craft typographic & graphic social ad visual for this prompt: "${params.prompt.trim().slice(0, 500)}" (aspect ratio ${params.aspectRatio}).
Return cohesive editorial colors (never neon clutter), crisp ad copy, layout style, and geometric motif.`,
    config: {
      systemInstruction:
        'You are an editorial brand graphic designer crafting bold, minimalist Swiss/luxury social media campaign posters with strong contrast and WCAG AA readability.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          explanation: { type: Type.STRING },
          bgStartHex: { type: Type.STRING },
          bgMidHex: { type: Type.STRING },
          bgEndHex: { type: Type.STRING },
          accentHex: { type: Type.STRING },
          textHex: { type: Type.STRING },
          kicker: { type: Type.STRING, description: 'Short 2-4 word editorial kicker.' },
          headline: { type: Type.STRING, description: 'Punchy 3-7 word campaign headline.' },
          subheadline: { type: Type.STRING, description: '1 concise supporting value proposition line.' },
          ctaLabel: { type: Type.STRING, description: 'Short CTA button text.' },
          layoutStyle: {
            type: Type.STRING,
            enum: ['editorial-split', 'centered-bold', 'minimal-frame', 'diagonal-kinetic'],
          },
          motif: {
            type: Type.STRING,
            enum: ['rings', 'grid', 'waves', 'sunburst'],
          },
        },
        required: [
          'explanation',
          'bgStartHex',
          'bgMidHex',
          'bgEndHex',
          'accentHex',
          'textHex',
          'kicker',
          'headline',
          'subheadline',
          'ctaLabel',
          'layoutStyle',
          'motif',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Gemini returned an empty poster design.');
  return JSON.parse(text) as PosterDesignRecipe;
}

export async function generateMotionStoryboard(params: {
  prompt: string;
  mode: 'text2video' | 'image2video' | 'animate';
  startFrameDataUrl?: string;
  endFrameDataUrl?: string;
}): Promise<MotionPlanRecipe> {
  const ai = getGeminiClient();
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

  if (params.startFrameDataUrl) {
    const start = parseDataUrlImage(params.startFrameDataUrl);
    parts.push({ inlineData: start });
  }
  if (params.endFrameDataUrl) {
    const end = parseDataUrlImage(params.endFrameDataUrl);
    parts.push({ inlineData: end });
  }

  parts.push({
    text: `Create a punchy short-form social video motion plan for mode "${params.mode}".
Creative direction: "${params.prompt.trim().slice(0, 600)}".
Return optimal camera motion, start-to-end transition style, duration (4 to 10 seconds), and exactly 3 concise storyboard beat overlays (kicker, headline, subline, background hex, accent hex).`,
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction:
        'You are a motion graphics director building high-retention 6-10 second social video ads for Instagram Reels, TikTok, and YouTube Shorts.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          cameraMotion: {
            type: Type.STRING,
            enum: ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift'],
          },
          transitionStyle: {
            type: Type.STRING,
            enum: ['crossfade', 'slide-left', 'push-up', 'iris'],
          },
          durationSec: { type: Type.NUMBER, description: 'Integer seconds from 4 to 10.' },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                kicker: { type: Type.STRING },
                headline: { type: Type.STRING },
                subline: { type: Type.STRING },
                bgHex: { type: Type.STRING },
                accentHex: { type: Type.STRING },
              },
              required: ['kicker', 'headline', 'subline', 'bgHex', 'accentHex'],
            },
          },
        },
        required: ['summary', 'cameraMotion', 'transitionStyle', 'durationSec', 'scenes'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Gemini returned an empty motion plan.');
  const parsed = JSON.parse(text) as MotionPlanRecipe;
  return {
    ...parsed,
    durationSec: Math.min(12, Math.max(4, Math.round(Number(parsed.durationSec) || 6))),
    scenes: Array.isArray(parsed.scenes) && parsed.scenes.length > 0 ? parsed.scenes.slice(0, 4) : [],
  };
}

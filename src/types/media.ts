import type { AspectRatioOption } from './studio';

export interface ImageEditSettings {
  brightness: number; // 50..150 (100 default)
  contrast: number; // 50..150 (100 default)
  saturation: number; // 0..200 (100 default)
  warmth: number; // -50..50 (0 default)
  vignette: number; // 0..80 (0 default)
  zoom: number; // 1..2 (1 default)
  rotation: number; // 0 | 90 | 180 | 270
  flipH: boolean;
  flipV: boolean;
  tintHex: string;
  tintOpacity: number; // 0..0.4
  headline: string;
  subheadline: string;
  ctaLabel: string;
  textPosition: 'top' | 'center' | 'bottom';
  textColor: string;
  accentColor: string;
  aspectRatio: AspectRatioOption;
}

export const DEFAULT_IMAGE_EDIT: ImageEditSettings = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  vignette: 0,
  zoom: 1,
  rotation: 0,
  flipH: false,
  flipV: false,
  tintHex: '#1D4ED8',
  tintOpacity: 0,
  headline: '',
  subheadline: '',
  ctaLabel: '',
  textPosition: 'bottom',
  textColor: '#FFFFFF',
  accentColor: '#1D4ED8',
  aspectRatio: '4:5',
};

export interface ImageToTextAnalysis {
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

export interface ImageRestyleResponse {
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

export interface PosterDesignResponse {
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

export type CameraMotionPreset = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'drift';
export type FrameTransitionPreset = 'crossfade' | 'slide-left' | 'push-up' | 'iris';

export interface StoryboardScene {
  kicker: string;
  headline: string;
  subline: string;
  bgHex: string;
  accentHex: string;
}

export interface MotionPlanResponse {
  summary: string;
  cameraMotion: CameraMotionPreset;
  transitionStyle: FrameTransitionPreset;
  durationSec: number;
  scenes: StoryboardScene[];
}

export interface RenderedMediaAsset {
  url: string;
  mediaType: 'image' | 'video';
  aspectRatio: AspectRatioOption;
  label: string;
}

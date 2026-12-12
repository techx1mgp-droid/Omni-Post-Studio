export type SocialChannel = 'instagram' | 'tiktok' | 'facebook' | 'youtube';
export type AspectRatioOption = '1:1' | '4:5' | '9:16' | '16:9';
export type PostStatus = 'draft' | 'scheduled' | 'published' | 'archived';
export type CampaignObjective = 'conversions' | 'awareness' | 'traffic' | 'video_views';
export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed';
export type WorkspaceTab =
  | 'overview'
  | 'postmaker'
  | 'media'
  | 'campaigns'
  | 'characters'
  | 'integrations';

export type ExternalProviderId =
  | 'gemini'
  | 'omniroute'
  | 'openrouter'
  | 'openai'
  | 'fal'
  | 'replicate';

export type RoutableAiProvider = 'auto' | 'gemini' | 'omniroute' | 'openrouter' | 'openai';

export interface ExternalProviderInfo {
  id: ExternalProviderId;
  label: string;
  category: 'router' | 'llm' | 'media';
  configured: boolean;
  baseUrlDisplay: string;
  defaultModel: string;
  requiredSecrets: string[];
  docsUrl: string;
  description: string;
}

export interface AiRoutingPreference {
  provider: RoutableAiProvider;
  modelOverride: string;
}

export interface SocialPost {
  id: string;
  ownerId: string;
  title: string;
  hook: string;
  caption: string;
  callToAction: string;
  hashtags: string[];
  channels: SocialChannel[];
  mediaUrl: string;
  aspectRatio: AspectRatioOption;
  status: PostStatus;
  scheduledFor: string;
  publishReceiptId: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AdCampaign {
  id: string;
  ownerId: string;
  name: string;
  objective: CampaignObjective;
  channels: SocialChannel[];
  status: CampaignStatus;
  dailyBudget: number;
  totalSpend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  roas: number;
  targetAudience: string;
  linkedPostId: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CampaignDeliverable {
  id: string;
  label: string;
  done: boolean;
  ownerRole: string;
}

export interface CampaignFolder {
  id: string; // matches campaignId
  ownerId: string;
  campaignId: string;
  brief: string;
  visualDirection: string;
  brandNotes: string;
  assignedCharacterIds: string[];
  deliverables: CampaignDeliverable[];
  createdAtIso: string;
  updatedAtIso: string;
}

export type CampaignAssetType = 'image' | 'video' | 'reference' | 'copy_deck';
export type CampaignAssetSource = 'studio' | 'imported' | 'generated' | 'character_ref';

export interface CampaignAsset {
  id: string;
  ownerId: string;
  campaignId: string;
  name: string;
  assetType: CampaignAssetType;
  source: CampaignAssetSource;
  mediaUrl: string;
  aspectRatio: AspectRatioOption;
  dimensions: string;
  durationSec: number;
  notes: string;
  tags: string[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CharacterReferenceSheet {
  id: string;
  label: string;
  angle: string;
  imageUrl: string;
  seed: number;
  notes: string;
}

export interface CharacterSeedPreset {
  label: string;
  seed: number;
  expression: string;
  notes: string;
}

export type CharacterStatus = 'active' | 'draft' | 'archived';

export interface CharacterBible {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  archetype: string;
  ageRange: string;
  status: CharacterStatus;
  masterSeed: number;
  modelProfile: string;
  consistencyPrompt: string;
  negativePrompt: string;
  bio: string;
  voiceTone: string;
  appearance: string;
  wardrobe: string;
  lightingStyle: string;
  catchphrases: string[];
  paletteHexes: string[];
  campaignIds: string[];
  primaryImageUrl: string;
  referenceSheets: CharacterReferenceSheet[];
  seedPresets: CharacterSeedPreset[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ImportedMediaItem {
  id: string;
  name: string;
  mediaType: 'image' | 'video';
  url: string;
  aspectRatio: AspectRatioOption;
  dimensions: string;
  durationSec: number;
  sizeLabel: string;
  importedAtIso: string;
}

export interface ChannelIntegrationStatus {
  provider: 'meta' | 'tiktok' | 'youtube';
  connected: boolean;
  oauthConfigured: boolean;
  mode: 'live' | 'sandbox';
  accountLabel: string;
  redirectUri: string;
  requiredSecrets: string[];
}

export interface IntegrationsStatusResponse {
  gemini: {
    configured: boolean;
    model: string;
  };
  externalProviders?: ExternalProviderInfo[];
  channels: Record<SocialChannel, ChannelIntegrationStatus>;
}

export interface GeneratedPostPayload {
  title: string;
  hook: string;
  caption: string;
  callToAction: string;
  hashtags: string[];
  channelNotes: Record<SocialChannel, string>;
  routedVia?: string;
}

export interface CampaignOptimizationPayload {
  summary: string;
  budgetRecommendation: string;
  audienceAdjustment: string;
  priorityChannel: string;
  testHooks: string[];
}

export interface PublishDelivery {
  channel: SocialChannel;
  mode: 'live' | 'sandbox';
  status: 'published' | 'queued' | 'error';
  externalId: string;
  detail: string;
}

export interface PublishResponse {
  receiptId: string;
  dispatchedAt: string;
  deliveries: PublishDelivery[];
}

export const BLUEPRINT_LIMITS = {
  titleMax: 140,
  hookMax: 180,
  captionMax: 2200,
  ctaMax: 60,
  hashtagsMaxCount: 15,
  hashtagMaxLen: 40,
  mediaUrlMax: 500,
  audienceMax: 300,
  budgetMin: 5,
  budgetMax: 50000,
  briefMax: 2000,
  directionMax: 1000,
  assetNotesMax: 500,
  characterNameMax: 120,
  consistencyPromptMax: 1500,
  negativePromptMax: 600,
  bioMax: 1500,
  masterSeedMax: 2147483647,
} as const;

export const CHANNEL_META: Record<
  SocialChannel,
  {
    label: string;
    short: string;
    placement: string;
    recommendedAspect: AspectRatioOption;
    accentText: string;
  }
> = {
  instagram: {
    label: 'Instagram',
    short: 'IG',
    placement: 'Reels & Feed',
    recommendedAspect: '4:5',
    accentText: 'text-rose-700',
  },
  tiktok: {
    label: 'TikTok',
    short: 'TT',
    placement: 'In-Feed Spark Ads',
    recommendedAspect: '9:16',
    accentText: 'text-slate-900',
  },
  facebook: {
    label: 'Facebook',
    short: 'FB',
    placement: 'Feed & Advantage+',
    recommendedAspect: '1:1',
    accentText: 'text-blue-700',
  },
  youtube: {
    label: 'YouTube',
    short: 'YT',
    placement: 'Shorts & In-Stream',
    recommendedAspect: '16:9',
    accentText: 'text-red-700',
  },
};

import { GoogleGenAI, Type } from '@google/genai';

export interface GeneratedPostResult {
  title: string;
  hook: string;
  caption: string;
  callToAction: string;
  hashtags: string[];
  channelNotes: {
    instagram: string;
    tiktok: string;
    facebook: string;
    youtube: string;
  };
}

export interface CampaignOptimizationResult {
  summary: string;
  budgetRecommendation: string;
  audienceAdjustment: string;
  testHooks: string[];
  priorityChannel: string;
}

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

function normalizeGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API key was rejected. Please verify your GEMINI_API_KEY in AI Studio under Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached. Try again shortly or select a billing-enabled key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Gemini request failed.',
  };
}

export async function generateSocialPost(params: {
  brief: string;
  tone: string;
  objective: string;
  channels: string[];
}): Promise<GeneratedPostResult> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Create a high-performing social media post and paid ad creative package for the following brief.
Product/Offer Brief: ${params.brief}
Brand Tone: ${params.tone}
Campaign Objective: ${params.objective}
Target Channels: ${params.channels.join(', ')}

Keep copy authentic, specific, and conversion-ready. Provide up to 8 concise hashtags without the # symbol.`,
    config: {
      systemInstruction:
        'You are a senior performance creative strategist who writes crisp, non-generic social ad copy tailored for Instagram, TikTok, Facebook, and YouTube Shorts.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short internal creative title (max 80 chars).' },
          hook: { type: Type.STRING, description: 'First-line scroll stopper or 2-second video hook.' },
          caption: { type: Type.STRING, description: 'Main social post body copy (2-4 punchy sentences).' },
          callToAction: { type: Type.STRING, description: 'Short CTA button text (e.g. Shop Collection, Book Demo).' },
          hashtags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '6 to 8 clean lowercase hashtags without the # prefix.',
          },
          channelNotes: {
            type: Type.OBJECT,
            properties: {
              instagram: { type: Type.STRING, description: '1-sentence visual/carousel pacing tip for Instagram.' },
              tiktok: { type: Type.STRING, description: '1-sentence opening visual shot & audio pacing tip for TikTok.' },
              facebook: { type: Type.STRING, description: '1-sentence primary headline angle for Facebook Feed.' },
              youtube: { type: Type.STRING, description: '1-sentence Shorts title & pinned comment strategy for YouTube.' },
            },
            required: ['instagram', 'tiktok', 'facebook', 'youtube'],
          },
        },
        required: ['title', 'hook', 'caption', 'callToAction', 'hashtags', 'channelNotes'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  const parsed = JSON.parse(text) as GeneratedPostResult;
  return {
    ...parsed,
    hashtags: Array.isArray(parsed.hashtags)
      ? parsed.hashtags.map((tag) => String(tag).replace(/^#/, '').trim()).filter(Boolean).slice(0, 12)
      : [],
  };
}

export async function optimizeAdCampaign(params: {
  name: string;
  objective: string;
  channels: string[];
  dailyBudget: number;
  totalSpend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  roas: number;
  targetAudience: string;
}): Promise<CampaignOptimizationResult> {
  const ai = getGeminiClient();
  const ctr = params.impressions > 0 ? ((params.clicks / params.impressions) * 100).toFixed(2) : '0.00';
  const cpa = params.conversions > 0 ? (params.totalSpend / params.conversions).toFixed(2) : 'N/A';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Audit this paid social campaign and return concrete, numeric optimization actions.
Campaign: ${params.name}
Objective: ${params.objective}
Channels: ${params.channels.join(', ')}
Daily Budget: $${params.dailyBudget}
Total Spend: $${params.totalSpend}
Impressions: ${params.impressions}
Clicks: ${params.clicks} (CTR: ${ctr}%)
Conversions: ${params.conversions} (CPA: $${cpa})
ROAS: ${params.roas}x
Target Audience: ${params.targetAudience}`,
    config: {
      systemInstruction:
        'You are a performance media buyer managing multi-channel paid social budgets across Meta, TikTok, and YouTube. Give concise, practical recommendations grounded directly in the provided campaign numbers.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: '2-sentence diagnostic summary of current efficiency.' },
          budgetRecommendation: { type: Type.STRING, description: 'Specific daily budget pacing or split adjustment.' },
          audienceAdjustment: { type: Type.STRING, description: 'Concrete targeting or exclusion tweak.' },
          priorityChannel: { type: Type.STRING, description: 'Best channel to scale next from the active list.' },
          testHooks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 fresh A/B test ad hooks to combat creative fatigue.',
          },
        },
        required: ['summary', 'budgetRecommendation', 'audienceAdjustment', 'priorityChannel', 'testHooks'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty optimization response.');
  }
  return JSON.parse(text) as CampaignOptimizationResult;
}

export { normalizeGeminiError };

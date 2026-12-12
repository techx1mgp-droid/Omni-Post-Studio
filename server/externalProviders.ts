import { GoogleGenAI, Type } from '@google/genai';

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

export interface CharacterBibleDraft {
  name: string;
  role: string;
  archetype: string;
  ageRange: string;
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
  seedPresets: Array<{
    label: string;
    seed: number;
    expression: string;
    notes: string;
  }>;
  routedVia: string;
}

const MODEL_ALIAS_PATTERN = /^[a-zA-Z0-9._:/\-]{2,96}$/;

function isSafeExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata & link-local SSRF targets
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.startsWith('169.254.') ||
      host === '0.0.0.0' ||
      host === '::1'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getOmniRouteBaseUrl(): string {
  const configured = process.env['OMNIROUTE_BASE_URL']?.trim();
  if (configured) {
    const validated = isSafeExternalUrl(configured);
    if (validated) {
      return validated.toString().replace(/\/+$/, '');
    }
  }
  return 'https://api.omniroute.ai/v1';
}

function sanitizeModelAlias(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (trimmed && MODEL_ALIAS_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function getExternalProvidersStatus(): ExternalProviderInfo[] {
  const geminiConfigured = Boolean(
    process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY',
  );
  const omnirouteConfigured = Boolean(process.env['OMNIROUTE_API_KEY']?.trim());
  const openrouterConfigured = Boolean(process.env['OPENROUTER_API_KEY']?.trim());
  const openaiConfigured = Boolean(process.env['OPENAI_API_KEY']?.trim());
  const falConfigured = Boolean(process.env['FAL_KEY']?.trim());
  const replicateConfigured = Boolean(process.env['REPLICATE_API_TOKEN']?.trim());

  return [
    {
      id: 'omniroute',
      label: 'OmniRoute Universal Gateway',
      category: 'router',
      configured: omnirouteConfigured,
      baseUrlDisplay: getOmniRouteBaseUrl(),
      defaultModel: sanitizeModelAlias(process.env['OMNIROUTE_MODEL'], 'openai/gpt-4o-mini'),
      requiredSecrets: ['OMNIROUTE_API_KEY', 'OMNIROUTE_BASE_URL', 'OMNIROUTE_MODEL'],
      docsUrl: 'https://omniroute.ai',
      description:
        'Route copywriting, character bible synthesis, and campaign audits across 100+ LLMs via one OpenAI-compatible OmniRoute endpoint with automatic fallback.',
    },
    {
      id: 'gemini',
      label: 'Google Gemini Direct',
      category: 'llm',
      configured: geminiConfigured,
      baseUrlDisplay: 'generativelanguage.googleapis.com',
      defaultModel: 'gemini-4-hydrogen',
      requiredSecrets: ['GEMINI_API_KEY'],
      docsUrl: 'https://ai.google.dev',
      description:
        'Native multimodal Gemini 4 Hydrogen engine powering vision image-to-text, poster art direction, motion storyboarding, and structured ad copy.',
    },
    {
      id: 'openrouter',
      label: 'OpenRouter Gateway',
      category: 'router',
      configured: openrouterConfigured,
      baseUrlDisplay: 'https://openrouter.ai/api/v1',
      defaultModel: sanitizeModelAlias(process.env['OPENROUTER_MODEL'], 'google/gemini-2.5-flash'),
      requiredSecrets: ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL'],
      docsUrl: 'https://openrouter.ai/docs',
      description:
        'Multi-model OpenAI-compatible routing across Anthropic, OpenAI, Google, and open-weight models using a single server-side key.',
    },
    {
      id: 'openai',
      label: 'OpenAI Direct API',
      category: 'llm',
      configured: openaiConfigured,
      baseUrlDisplay: 'https://api.openai.com/v1',
      defaultModel: sanitizeModelAlias(process.env['OPENAI_MODEL'], 'gpt-4o-mini'),
      requiredSecrets: ['OPENAI_API_KEY', 'OPENAI_MODEL'],
      docsUrl: 'https://platform.openai.com/docs',
      description:
        'Direct OpenAI chat completions for ad hook generation, script writing, and character bible expansions.',
    },
    {
      id: 'fal',
      label: 'Fal.ai Media Inference',
      category: 'media',
      configured: falConfigured,
      baseUrlDisplay: 'https://fal.run',
      defaultModel: 'fal-ai/flux/dev',
      requiredSecrets: ['FAL_KEY'],
      docsUrl: 'https://fal.ai/docs',
      description:
        'Seed-locked Flux character consistency renders and fast image-to-video generation via server-side Fal credentials.',
    },
    {
      id: 'replicate',
      label: 'Replicate Model Runner',
      category: 'media',
      configured: replicateConfigured,
      baseUrlDisplay: 'https://api.replicate.com/v1',
      defaultModel: 'black-forest-labs/flux-1.1-pro',
      requiredSecrets: ['REPLICATE_API_TOKEN'],
      docsUrl: 'https://replicate.com/docs',
      description:
        'Run custom LoRA character weights, deterministic seed sheets, and video diffusion pipelines on Replicate.',
    },
  ];
}

function resolveOpenAICompatibleConfig(
  provider: 'omniroute' | 'openrouter' | 'openai',
  modelOverride?: string,
): { apiKey: string; baseUrl: string; model: string; label: string } | null {
  if (provider === 'omniroute') {
    const apiKey = process.env['OMNIROUTE_API_KEY']?.trim();
    if (!apiKey) return null;
    return {
      apiKey,
      baseUrl: getOmniRouteBaseUrl(),
      model: sanitizeModelAlias(
        modelOverride || process.env['OMNIROUTE_MODEL'],
        'openai/gpt-4o-mini',
      ),
      label: 'OmniRoute',
    };
  }
  if (provider === 'openrouter') {
    const apiKey = process.env['OPENROUTER_API_KEY']?.trim();
    if (!apiKey) return null;
    return {
      apiKey,
      baseUrl: 'https://openrouter.ai/api/v1',
      model: sanitizeModelAlias(
        modelOverride || process.env['OPENROUTER_MODEL'],
        'google/gemini-2.5-flash',
      ),
      label: 'OpenRouter',
    };
  }
  const apiKey = process.env['OPENAI_API_KEY']?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: 'https://api.openai.com/v1',
    model: sanitizeModelAlias(modelOverride || process.env['OPENAI_MODEL'], 'gpt-4o-mini'),
    label: 'OpenAI',
  };
}

export async function callExternalChatJson<T>(params: {
  provider: 'omniroute' | 'openrouter' | 'openai';
  modelOverride?: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ data: T; routedVia: string }> {
  const cfg = resolveOpenAICompatibleConfig(params.provider, params.modelOverride);
  if (!cfg) {
    throw new Error(
      `${params.provider.toUpperCase()} API key is not configured on the server. Add it in Settings > Secrets.`,
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22_000);
  try {
    const resp = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.7,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
      }),
    });

    const raw = (await resp.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };

    if (!resp.ok) {
      throw new Error(raw.error?.message || `${cfg.label} returned HTTP ${resp.status}.`);
    }

    const content = raw.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error(`${cfg.label} returned an empty response.`);
    }

    const jsonText = content.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return {
      data: JSON.parse(jsonText) as T,
      routedVia: `${cfg.label} (${cfg.model})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testExternalProviderConnection(
  provider: ExternalProviderId,
): Promise<{ ok: boolean; provider: ExternalProviderId; latencyMs: number; detail: string }> {
  const start = Date.now();

  if (provider === 'gemini') {
    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return {
        ok: false,
        provider,
        latencyMs: Date.now() - start,
        detail: 'GEMINI_API_KEY is not set in Settings > Secrets.',
      };
    }
    try {
      const ai = new GoogleGenAI({ apiKey });
      const res = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Reply with OK',
      });
      return {
        ok: Boolean(res.text),
        provider,
        latencyMs: Date.now() - start,
        detail: 'Gemini 4 Hydrogen responded cleanly from server.',
      };
    } catch {
      return {
        ok: false,
        provider,
        latencyMs: Date.now() - start,
        detail: 'Gemini connection check failed. Verify GEMINI_API_KEY in Settings > Secrets.',
      };
    }
  }

  if (provider === 'omniroute' || provider === 'openrouter' || provider === 'openai') {
    const cfg = resolveOpenAICompatibleConfig(provider);
    if (!cfg) {
      return {
        ok: false,
        provider,
        latencyMs: Date.now() - start,
        detail: `Add ${provider.toUpperCase()}_API_KEY in Settings > Secrets to enable live ${provider} routing.`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const resp = await fetch(`${cfg.baseUrl}/models`, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
        },
      });
      if (!resp.ok) {
        return {
          ok: false,
          provider,
          latencyMs: Date.now() - start,
          detail: `${cfg.label} gateway returned HTTP ${resp.status}. Check your secret key and base URL.`,
        };
      }
      const data = (await resp.json().catch(() => ({}))) as { data?: unknown[] };
      const count = Array.isArray(data.data) ? data.data.length : undefined;
      return {
        ok: true,
        provider,
        latencyMs: Date.now() - start,
        detail: count
          ? `Connected to ${cfg.label} (${count} routable models available).`
          : `Connected to ${cfg.label} gateway successfully.`,
      };
    } catch {
      return {
        ok: false,
        provider,
        latencyMs: Date.now() - start,
        detail: `Could not reach ${cfg.label} at ${cfg.baseUrl}.`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  if (provider === 'fal') {
    const key = process.env['FAL_KEY']?.trim();
    return {
      ok: Boolean(key),
      provider,
      latencyMs: Date.now() - start,
      detail: key
        ? 'FAL_KEY is configured on the server and ready for media inference.'
        : 'Add FAL_KEY in Settings > Secrets to enable Fal.ai rendering.',
    };
  }

  const replicateToken = process.env['REPLICATE_API_TOKEN']?.trim();
  if (!replicateToken) {
    return {
      ok: false,
      provider,
      latencyMs: Date.now() - start,
      detail: 'Add REPLICATE_API_TOKEN in Settings > Secrets to enable Replicate inference.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const resp = await fetch('https://api.replicate.com/v1/account', {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${replicateToken}` },
    });
    return {
      ok: resp.ok,
      provider,
      latencyMs: Date.now() - start,
      detail: resp.ok
        ? 'Connected to Replicate API account successfully.'
        : `Replicate returned HTTP ${resp.status}. Check REPLICATE_API_TOKEN.`,
    };
  } catch {
    return {
      ok: false,
      provider,
      latencyMs: Date.now() - start,
      detail: 'Unable to reach Replicate API.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateCharacterBibleDraft(params: {
  concept: string;
  campaignName?: string;
  provider?: RoutableAiProvider;
  modelOverride?: string;
}): Promise<CharacterBibleDraft> {
  const concept = params.concept.trim().slice(0, 600);
  const campaignContext = params.campaignName?.trim().slice(0, 140) || '';
  const preferred = params.provider || 'auto';

  const systemPrompt =
    'You are a lead commercial casting director and AI visual consistency supervisor. Return strictly valid JSON with fields: name, role, archetype, ageRange, masterSeed (integer 10000000-999999999), modelProfile, consistencyPrompt, negativePrompt, bio, voiceTone, appearance, wardrobe, lightingStyle, catchphrases (array of 3 strings), paletteHexes (array of 4 hex colors), seedPresets (array of 3 objects with label, seed, expression, notes).';
  const userPrompt = `Create a complete, production-ready commercial Character Bible & visual seed specification for: "${concept}".${campaignContext ? ` Target Ad Campaign: "${campaignContext}".` : ''}`;

  // Determine whether to route via OmniRoute / OpenRouter / OpenAI
  let externalTarget: 'omniroute' | 'openrouter' | 'openai' | null = null;
  if (preferred === 'omniroute' || preferred === 'openrouter' || preferred === 'openai') {
    externalTarget = preferred;
  } else if (preferred === 'auto' && process.env['OMNIROUTE_API_KEY']?.trim()) {
    externalTarget = 'omniroute';
  }

  if (externalTarget) {
    const { data, routedVia } = await callExternalChatJson<Omit<CharacterBibleDraft, 'routedVia'>>({
      provider: externalTarget,
      modelOverride: params.modelOverride,
      systemPrompt,
      userPrompt,
    });
    const baseSeed = Math.max(100000, Math.min(2147483647, Math.trunc(Number(data.masterSeed) || 48291044)));
    return {
      ...data,
      masterSeed: baseSeed,
      catchphrases: Array.isArray(data.catchphrases) ? data.catchphrases.slice(0, 6).map(String) : [],
      paletteHexes: Array.isArray(data.paletteHexes) ? data.paletteHexes.slice(0, 6).map(String) : ['#0F172A', '#334155', '#E2E8F0', '#2563EB'],
      seedPresets: Array.isArray(data.seedPresets)
        ? data.seedPresets.slice(0, 6).map((sp, i) => ({
            label: String(sp.label || `Variant ${i + 1}`),
            seed: Math.max(1, Math.min(2147483647, Math.trunc(Number(sp.seed) || baseSeed + (i + 1) * 37))),
            expression: String(sp.expression || 'Natural editorial'),
            notes: String(sp.notes || ''),
          }))
        : [],
      routedVia,
    };
  }

  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction:
        'You are a lead commercial casting director and AI visual consistency supervisor creating rich, authentic character bibles for repeatable ad shoots and AI image/video generation.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          role: { type: Type.STRING },
          archetype: { type: Type.STRING },
          ageRange: { type: Type.STRING },
          masterSeed: { type: Type.INTEGER },
          modelProfile: { type: Type.STRING },
          consistencyPrompt: { type: Type.STRING },
          negativePrompt: { type: Type.STRING },
          bio: { type: Type.STRING },
          voiceTone: { type: Type.STRING },
          appearance: { type: Type.STRING },
          wardrobe: { type: Type.STRING },
          lightingStyle: { type: Type.STRING },
          catchphrases: { type: Type.ARRAY, items: { type: Type.STRING } },
          paletteHexes: { type: Type.ARRAY, items: { type: Type.STRING } },
          seedPresets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                seed: { type: Type.INTEGER },
                expression: { type: Type.STRING },
                notes: { type: Type.STRING },
              },
              required: ['label', 'seed', 'expression', 'notes'],
            },
          },
        },
        required: [
          'name',
          'role',
          'archetype',
          'ageRange',
          'masterSeed',
          'modelProfile',
          'consistencyPrompt',
          'negativePrompt',
          'bio',
          'voiceTone',
          'appearance',
          'wardrobe',
          'lightingStyle',
          'catchphrases',
          'paletteHexes',
          'seedPresets',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) throw new Error('Gemini returned an empty character bible draft.');
  const parsed = JSON.parse(text) as Omit<CharacterBibleDraft, 'routedVia'>;
  const baseSeed = Math.max(100000, Math.min(2147483647, Math.trunc(Number(parsed.masterSeed) || 48291044)));
  return {
    ...parsed,
    masterSeed: baseSeed,
    routedVia: 'Gemini Direct (gemini-4-hydrogen)',
  };
}

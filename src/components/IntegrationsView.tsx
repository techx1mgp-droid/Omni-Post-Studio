import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Zap,
} from 'lucide-react';
import {
  CHANNEL_META,
  type AiRoutingPreference,
  type ExternalProviderId,
  type IntegrationsStatusResponse,
  type RoutableAiProvider,
  type SocialChannel,
} from '../types/studio';

interface IntegrationsViewProps {
  status: IntegrationsStatusResponse | null;
  loading: boolean;
  aiRouting: AiRoutingPreference;
  onChangeAiRouting: (next: AiRoutingPreference) => void;
  onRefresh: () => Promise<void>;
}

type ProviderKey = 'meta' | 'tiktok' | 'youtube';

const PROVIDER_DETAILS: Record<
  ProviderKey,
  {
    title: string;
    channels: SocialChannel[];
    portalName: string;
    portalUrl: string;
    secretKeys: string[];
    description: string;
  }
> = {
  meta: {
    title: 'Meta Business (Instagram & Facebook)',
    channels: ['instagram', 'facebook'],
    portalName: 'Meta for Developers',
    portalUrl: 'https://developers.facebook.com/apps/',
    secretKeys: [
      'META_APP_ID',
      'META_APP_SECRET',
      'META_ACCESS_TOKEN',
      'META_IG_BUSINESS_ID',
      'META_FB_PAGE_ID',
      'META_AD_ACCOUNT_ID',
    ],
    description:
      'Connect Instagram Business accounts, Facebook Pages, and Meta Marketing API ad accounts using one Meta OAuth app.',
  },
  tiktok: {
    title: 'TikTok for Business & Creator API',
    channels: ['tiktok'],
    portalName: 'TikTok for Developers',
    portalUrl: 'https://developers.tiktok.com/',
    secretKeys: [
      'TIKTOK_CLIENT_KEY',
      'TIKTOK_CLIENT_SECRET',
      'TIKTOK_ACCESS_TOKEN',
      'TIKTOK_ADVERTISER_ID',
    ],
    description:
      'Publish vertical video drafts, Spark Ads creatives, and pull TikTok Ads Manager campaign delivery telemetry.',
  },
  youtube: {
    title: 'YouTube Data API v3',
    channels: ['youtube'],
    portalName: 'Google Cloud Console',
    portalUrl: 'https://console.cloud.google.com/apis/credentials',
    secretKeys: [
      'YOUTUBE_CLIENT_ID',
      'YOUTUBE_CLIENT_SECRET',
      'YOUTUBE_REFRESH_TOKEN',
      'YOUTUBE_CHANNEL_ID',
    ],
    description:
      'Upload Shorts and landscape video ads, manage titles and pinned descriptions, and track channel views.',
  },
};

const ROUTING_OPTIONS: Array<{ value: RoutableAiProvider; label: string; hint: string }> = [
  { value: 'auto', label: 'Auto (OmniRoute if set, else Gemini)', hint: 'Recommended' },
  { value: 'omniroute', label: 'OmniRoute Gateway', hint: 'OMNIROUTE_API_KEY' },
  { value: 'gemini', label: 'Gemini Direct', hint: 'GEMINI_API_KEY' },
  { value: 'openrouter', label: 'OpenRouter Gateway', hint: 'OPENROUTER_API_KEY' },
  { value: 'openai', label: 'OpenAI Direct', hint: 'OPENAI_API_KEY' },
];

export function IntegrationsView({
  status,
  loading,
  aiRouting,
  onChangeAiRouting,
  onRefresh,
}: IntegrationsViewProps) {
  const [connectingProvider, setConnectingProvider] = useState<ProviderKey | null>(null);
  const [disconnectingProvider, setDisconnectingProvider] = useState<ProviderKey | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState<string | null>(null);

  // External AI Provider test states
  const [testingProviderId, setTestingProviderId] = useState<ExternalProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<ExternalProviderId, { ok: boolean; latencyMs: number; detail: string }>>
  >({});

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        setActionMessage('Channel connected successfully. Live API publishing is now active.');
        void onRefresh();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        setActionMessage(
          typeof event.data?.error === 'string'
            ? event.data.error
            : 'Channel authorization could not be completed.',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onRefresh, stopPolling]);

  const handleConnect = async (provider: ProviderKey) => {
    setActionMessage(null);
    setConnectingProvider(provider);
    try {
      const resp = await fetch(`/api/auth/url/${provider}`, { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        throw new Error(data.error || 'Could not start OAuth connection.');
      }

      const popup = window.open(data.url, `oauth_${provider}`, 'width=600,height=720');
      if (!popup) {
        setConnectingProvider(null);
        setActionMessage('Popups were blocked by your browser. Allow popups to connect channels.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        void onRefresh();
      }, 500);
    } catch (err) {
      setConnectingProvider(null);
      setActionMessage(err instanceof Error ? err.message : 'Unable to start OAuth flow.');
    }
  };

  const handleDisconnect = async (provider: ProviderKey) => {
    setDisconnectingProvider(provider);
    setActionMessage(null);
    try {
      const resp = await fetch(`/api/auth/disconnect/${provider}`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!resp.ok) {
        throw new Error('Could not disconnect channel.');
      }
      setActionMessage('Disconnected OAuth session. Channel returned to Sandbox Demo Mode.');
      await onRefresh();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Disconnect failed.');
    } finally {
      setDisconnectingProvider(null);
    }
  };

  const handleTestExternalProvider = async (providerId: ExternalProviderId) => {
    setTestingProviderId(providerId);
    try {
      const resp = await fetch('/api/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId }),
      });
      const data = (await resp.json()) as { ok: boolean; latencyMs: number; detail: string };
      setTestResults((prev) => ({ ...prev, [providerId]: data }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { ok: false, latencyMs: 0, detail: 'Network error testing server gateway.' },
      }));
    } finally {
      setTestingProviderId(null);
    }
  };

  const copyCallbackUri = async (uri: string) => {
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(uri);
      window.setTimeout(() => setCopiedUri(null), 1800);
    } catch {
      setActionMessage(`Copy this redirect URI manually: ${uri}`);
    }
  };

  const externalProviders = status?.externalProviders || [];

  return (
    <div className="space-y-6">
      {/* Server-Side Secret Architecture Overview */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
              <h2 className="text-base font-semibold">
                External AI Gateways (OmniRoute) & Social Channel Secrets
              </h2>
            </div>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              For security, all API keys—including{' '}
              <span className="font-mono text-xs text-slate-900">OMNIROUTE_API_KEY</span>,{' '}
              <span className="font-mono text-xs text-slate-900">GEMINI_API_KEY</span>,{' '}
              <span className="font-mono text-xs text-slate-900">FAL_KEY</span>, and social OAuth secrets—are stored in AI Studio under{' '}
              <span className="font-semibold text-slate-900">Settings → Secrets</span> and read exclusively by your Express backend proxy. They are never entered in browser forms or exposed to client code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>

        {/* Active AI Provider Router Preference */}
        <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-semibold text-slate-900 mb-1.5">
              Active Studio AI Gateway Route
            </label>
            <select
              value={aiRouting.provider}
              onChange={(e) =>
                onChangeAiRouting({
                  ...aiRouting,
                  provider: e.target.value as RoutableAiProvider,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-700"
            >
              {ROUTING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.hint})
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-900 mb-1.5">
              Optional Model Alias Override
            </label>
            <input
              type="text"
              value={aiRouting.modelOverride}
              onChange={(e) =>
                onChangeAiRouting({ ...aiRouting, modelOverride: e.target.value })
              }
              placeholder="e.g. openai/gpt-4o-mini or claude-3.7-sonnet"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>
          <div className="lg:col-span-3">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Applies immediately to Character Bible synthesis and Postmaker copy generation via server proxy.
            </p>
          </div>
        </div>
      </section>

      {actionMessage && (
        <div
          role="status"
          className="bg-slate-900 text-white rounded-xl px-4 py-3 text-xs leading-relaxed"
        >
          {actionMessage}
        </div>
      )}

      {/* External AI Providers & OmniRoute Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-700" />
            External AI API Gateways & Media Runners
          </h3>
          <p className="text-xs text-slate-500">
            Configure secrets in Settings → Secrets, then verify live connectivity
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {externalProviders.map((prov) => {
            const testRes = testResults[prov.id];
            return (
              <div
                key={prov.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-slate-500 capitalize">
                        {prov.category === 'router'
                          ? 'Universal API Router'
                          : prov.category === 'media'
                            ? 'Image / Video Inference'
                            : 'Direct LLM API'}
                      </p>
                      <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                        {prov.label}
                      </h4>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        prov.configured ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {prov.configured ? 'Key Configured' : 'Needs Secret'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{prov.description}</p>

                  <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px]">
                    <p className="text-slate-500">
                      Endpoint:{' '}
                      <span className="font-mono text-slate-800">{prov.baseUrlDisplay}</span>
                    </p>
                    <p className="text-slate-500">
                      Default Model:{' '}
                      <span className="font-mono text-slate-800">{prov.defaultModel}</span>
                    </p>
                    <p className="text-slate-500">
                      Secrets:{' '}
                      <span className="font-mono text-slate-800">
                        {prov.requiredSecrets.join(', ')}
                      </span>
                    </p>
                  </div>

                  {testRes && (
                    <div
                      className={`rounded-lg px-3 py-2 text-[11px] leading-relaxed ${
                        testRes.ok
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {testRes.detail}
                      {testRes.latencyMs > 0 ? ` (${testRes.latencyMs}ms)` : ''}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <a
                    href={prov.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    Docs
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleTestExternalProvider(prov.id)}
                    disabled={testingProviderId === prov.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg whitespace-nowrap"
                  >
                    {testingProviderId === prov.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5" />
                    )}
                    Test Gateway
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Channel Integration Cards */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Social Publishing & Ad Account OAuth
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {(['meta', 'tiktok', 'youtube'] as ProviderKey[]).map((provider) => {
            const detail = PROVIDER_DETAILS[provider];
            const primaryChannel = detail.channels[0];
            const chStatus = status?.channels[primaryChannel];
            const callbackUri = `${window.location.origin}/auth/callback/${provider}`;
            const isConnected = Boolean(chStatus?.connected);
            const oauthReady = Boolean(chStatus?.oauthConfigured);

            return (
              <div
                key={provider}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {detail.channels.map((c) => CHANNEL_META[c].label).join(' · ')}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                        {detail.title}
                      </h3>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        isConnected ? 'text-emerald-700' : 'text-slate-600'
                      }`}
                    >
                      {isConnected ? 'Live Connected' : 'Sandbox Mode'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{detail.description}</p>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">OAuth Callback URL</p>
                      <div className="mt-1 flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <code className="text-[11px] font-mono text-slate-700 truncate">
                          {callbackUri}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyCallbackUri(callbackUri)}
                          className="text-slate-500 hover:text-slate-900 shrink-0"
                          title="Copy redirect URI"
                        >
                          {copiedUri === callbackUri ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-medium text-slate-500">
                        Secrets in Settings → Secrets
                      </p>
                      <p className="mt-1 text-[11px] font-mono text-slate-700 leading-relaxed">
                        {detail.secretKeys.join(', ')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <a
                    href={detail.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    {detail.portalName}
                    <ExternalLink className="w-3 h-3" />
                  </a>

                  {isConnected ? (
                    <button
                      type="button"
                      onClick={() => void handleDisconnect(provider)}
                      disabled={disconnectingProvider === provider}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      {disconnectingProvider === provider ? 'Disconnecting...' : 'Disconnect'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleConnect(provider)}
                      disabled={connectingProvider === provider}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        oauthReady
                          ? 'text-white bg-blue-700 hover:bg-blue-800'
                          : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                      }`}
                    >
                      {connectingProvider === provider && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      {connectingProvider === provider
                        ? 'Authorizing...'
                        : oauthReady
                          ? 'Connect via OAuth'
                          : 'Check Secrets & Connect'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

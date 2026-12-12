import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Calendar,
  Check,
  Clapperboard,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { STUDIO_CREATIVE_LIBRARY } from '../data/demoWorkspace';
import {
  BLUEPRINT_LIMITS,
  CHANNEL_META,
  type AiRoutingPreference,
  type AspectRatioOption,
  type GeneratedPostPayload,
  type PublishResponse,
  type SocialChannel,
  type SocialPost,
} from '../types/studio';
import { MediaFrame } from './MediaFrame';

interface PostmakerViewProps {
  posts: SocialPost[];
  activePostId: string | null;
  aiRouting?: AiRoutingPreference;
  prefillHook?: string | null;
  onClearPrefillHook?: () => void;
  injectedMedia?: {
    url: string;
    mediaType: 'image' | 'video';
    aspectRatio: AspectRatioOption;
  } | null;
  onClearInjectedMedia?: () => void;
  injectedCopy?: {
    title: string;
    hook: string;
    caption: string;
    callToAction: string;
    hashtags: string[];
  } | null;
  onClearInjectedCopy?: () => void;
  onOpenMediaStudio: (currentImageUrl: string, aspectRatio: AspectRatioOption) => void;
  onSelectPostId: (id: string | null) => void;
  onSavePost: (
    postId: string | null,
    payload: Omit<SocialPost, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ) => Promise<SocialPost>;
  onDeletePost: (postId: string) => Promise<void>;
  onPublishStatusChange: (
    postId: string,
    status: SocialPost['status'],
    scheduledFor: string,
    receiptId: string,
  ) => Promise<void>;
}

const ALL_CHANNELS: SocialChannel[] = ['instagram', 'tiktok', 'facebook', 'youtube'];
const ASPECT_OPTIONS: AspectRatioOption[] = ['1:1', '4:5', '9:16', '16:9'];
const TONE_OPTIONS = [
  'Editorial & Direct',
  'High-Converting Performance',
  'Founder Storytelling',
  'Playful & Short-Form',
];

export function PostmakerView({
  posts,
  activePostId,
  aiRouting,
  prefillHook,
  onClearPrefillHook,
  injectedMedia,
  onClearInjectedMedia,
  injectedCopy,
  onClearInjectedCopy,
  onOpenMediaStudio,
  onSelectPostId,
  onSavePost,
  onDeletePost,
  onPublishStatusChange,
}: PostmakerViewProps) {
  const activePost = posts.find((p) => p.id === activePostId) || null;

  const [title, setTitle] = useState(activePost?.title || '');
  const [hook, setHook] = useState(activePost?.hook || '');
  const [caption, setCaption] = useState(activePost?.caption || '');
  const [callToAction, setCallToAction] = useState(activePost?.callToAction || 'Shop Now');
  const [hashtagsInput, setHashtagsInput] = useState(
    activePost?.hashtags.map((h) => `#${h}`).join(' ') || '#launch #studio #adcampaign',
  );
  const [channels, setChannels] = useState<SocialChannel[]>(
    activePost?.channels || ['instagram', 'tiktok', 'facebook'],
  );
  const [mediaUrl, setMediaUrl] = useState(
    activePost?.mediaUrl || STUDIO_CREATIVE_LIBRARY[0].url,
  );
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>(
    activePost?.aspectRatio || '4:5',
  );
  const [scheduledFor, setScheduledFor] = useState(activePost?.scheduledFor || '');

  // AI Brief Generator state
  const [aiBrief, setAiBrief] = useState('');
  const [aiTone, setAiTone] = useState(TONE_OPTIONS[0]);
  const [aiObjective, setAiObjective] = useState('conversions');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [channelNotes, setChannelNotes] = useState<Record<SocialChannel, string> | null>(null);

  // Preview & action states
  const [previewChannel, setPreviewChannel] = useState<SocialChannel>('instagram');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [publishReceipt, setPublishReceipt] = useState<PublishResponse | null>(null);

  useEffect(() => {
    if (activePost) {
      setTitle(activePost.title);
      setHook(activePost.hook);
      setCaption(activePost.caption);
      setCallToAction(activePost.callToAction);
      setHashtagsInput(activePost.hashtags.map((h) => `#${h}`).join(' '));
      setChannels(activePost.channels);
      setMediaUrl(activePost.mediaUrl || STUDIO_CREATIVE_LIBRARY[0].url);
      setMediaType('image');
      setAspectRatio(activePost.aspectRatio);
      setScheduledFor(activePost.scheduledFor);
      setPreviewChannel(activePost.channels[0] || 'instagram');
      setPublishReceipt(null);
      setStatusFeedback(null);
    }
  }, [activePostId]);

  useEffect(() => {
    if (injectedMedia) {
      setMediaUrl(injectedMedia.url);
      setMediaType(injectedMedia.mediaType);
      setAspectRatio(injectedMedia.aspectRatio);
      setStatusFeedback(
        injectedMedia.mediaType === 'video'
          ? 'Attached rendered video from Media Studio to your live placement preview.'
          : 'Applied edited image from Media Studio to your post.',
      );
      onClearInjectedMedia?.();
    }
  }, [injectedMedia, onClearInjectedMedia]);

  useEffect(() => {
    if (injectedCopy) {
      setTitle(injectedCopy.title);
      setHook(injectedCopy.hook);
      setCaption(injectedCopy.caption);
      setCallToAction(injectedCopy.callToAction);
      setHashtagsInput(injectedCopy.hashtags.map((h) => `#${h}`).join(' '));
      setStatusFeedback('Applied Gemini Image-to-Text copy & hashtags to your post.');
      onClearInjectedCopy?.();
    }
  }, [injectedCopy, onClearInjectedCopy]);

  useEffect(() => {
    if (prefillHook) {
      onSelectPostId(null);
      setTitle('A/B Hook Test Creative');
      setHook(prefillHook);
      setCaption(
        `${prefillHook}\n\nCrafted to lift thumb-stop ratio across paid social placements. Add your product details or run Gemini AI to expand.`,
      );
      setCallToAction('Learn More');
      setChannels(['instagram', 'tiktok', 'facebook', 'youtube']);
      setStatusFeedback('Loaded winning A/B test hook into a new draft.');
      onClearPrefillHook?.();
    }
  }, [prefillHook, onClearPrefillHook, onSelectPostId]);

  const parsedHashtags = hashtagsInput
    .split(/[\s,]+/)
    .map((h) => h.replace(/^#/, '').trim().slice(0, BLUEPRINT_LIMITS.hashtagMaxLen))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.hashtagsMaxCount);

  const toggleChannel = (ch: SocialChannel) => {
    setChannels((prev) => {
      if (prev.includes(ch)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== ch);
      }
      return [...prev, ch];
    });
  };

  const startNewDraft = () => {
    onSelectPostId(null);
    setTitle('');
    setHook('');
    setCaption('');
    setCallToAction('Shop Now');
    setHashtagsInput('#brandlaunch #socialads #creative');
    setChannels(['instagram', 'tiktok', 'facebook', 'youtube']);
    setMediaUrl(STUDIO_CREATIVE_LIBRARY[0].url);
    setAspectRatio('4:5');
    setScheduledFor('');
    setChannelNotes(null);
    setPublishReceipt(null);
    setStatusFeedback(null);
  };

  const handleLocalFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith('video/')) {
      const objectUrl = URL.createObjectURL(file);
      setMediaUrl(objectUrl);
      setMediaType('video');
      setStatusFeedback(`Loaded local video preview: ${file.name}`);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setStatusFeedback('Please select an image or video file (JPG, PNG, WebP, MP4, or WebM).');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setMediaUrl(objectUrl);
    setMediaType('image');
    setStatusFeedback(`Loaded local creative preview: ${file.name}`);
  };

  const handleGenerateWithGemini = async () => {
    if (aiBrief.trim().length < 4) {
      setAiError('Describe your product or offer first (at least 4 characters).');
      return;
    }
    setAiError(null);
    setAiLoading(true);
    try {
      const resp = await fetch('/api/gemini/generate-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brief: aiBrief,
          tone: aiTone,
          objective: aiObjective,
          channels,
          provider: aiRouting?.provider || 'auto',
          model: aiRouting?.modelOverride || undefined,
        }),
      });
      const data = (await resp.json()) as GeneratedPostPayload & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate post copy.');
      }
      setTitle(data.title);
      setHook(data.hook);
      setCaption(data.caption);
      setCallToAction(data.callToAction);
      setHashtagsInput(data.hashtags.map((t) => `#${t}`).join(' '));
      setChannelNotes(data.channelNotes);
      setStatusFeedback(
        `Generated multi-channel post package via ${data.routedVia || 'Gemini Direct'}.`,
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach Gemini service.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async (targetStatus?: SocialPost['status']) => {
    if (!title.trim() || !caption.trim()) {
      setStatusFeedback('Enter both a post title and caption before saving.');
      return null;
    }
    setSaving(true);
    setStatusFeedback(null);
    try {
      const safeMedia =
        mediaUrl.startsWith('blob:') || mediaUrl.startsWith('data:')
          ? STUDIO_CREATIVE_LIBRARY[0].url
          : mediaUrl;
      const saved = await onSavePost(activePost?.id || null, {
        title: title.trim(),
        hook: hook.trim(),
        caption: caption.trim(),
        callToAction: callToAction.trim() || 'Learn More',
        hashtags: parsedHashtags,
        channels,
        mediaUrl: safeMedia,
        aspectRatio,
        status: targetStatus || activePost?.status || (scheduledFor ? 'scheduled' : 'draft'),
        scheduledFor,
        publishReceiptId: activePost?.publishReceiptId || '',
      });
      onSelectPostId(saved.id);
      setStatusFeedback(
        targetStatus === 'scheduled'
          ? 'Post scheduled and saved.'
          : 'Post saved to workspace.',
      );
      return saved;
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Could not save post.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNow = async () => {
    if (!title.trim() || !caption.trim()) {
      setStatusFeedback('Add a title and caption before publishing.');
      return;
    }
    setPublishing(true);
    setStatusFeedback(null);
    try {
      let targetPostId = activePost?.id || null;
      if (!targetPostId) {
        const created = await handleSave('draft');
        if (!created) return;
        targetPostId = created.id;
      }

      const resp = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: title.trim(),
          caption: `${hook.trim() ? `${hook.trim()}\n\n` : ''}${caption.trim()}\n\n${parsedHashtags.map((t) => `#${t}`).join(' ')}`,
          channels,
          mediaUrl,
        }),
      });
      const data = (await resp.json()) as PublishResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Publish dispatch failed.');
      }
      setPublishReceipt(data);
      await onPublishStatusChange(targetPostId, 'published', scheduledFor, data.receiptId);
      setStatusFeedback(`Dispatched across ${channels.length} channel(s) · Receipt ${data.receiptId}`);
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Publish dispatch failed.');
    } finally {
      setPublishing(false);
    }
  };

  const previewAspectClass =
    previewChannel === 'tiktok'
      ? 'aspect-[9/16] max-h-[460px]'
      : previewChannel === 'youtube'
        ? 'aspect-video'
        : aspectRatio === '1:1'
          ? 'aspect-square'
          : aspectRatio === '9:16'
            ? 'aspect-[9/16] max-h-[440px]'
            : aspectRatio === '16:9'
              ? 'aspect-video'
              : 'aspect-[4/5] max-h-[420px]';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Editor Column */}
      <div className="xl:col-span-7 space-y-6">
        {/* Saved Posts Strip */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Creative Library</h2>
              <p className="text-xs text-slate-500">{posts.length} posts in workspace</p>
            </div>
            <button
              type="button"
              onClick={startNewDraft}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Blank Draft
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pt-3 pb-1">
            {posts.map((p) => {
              const selected = p.id === activePost?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPostId(p.id)}
                  className={`shrink-0 text-left px-3.5 py-2.5 rounded-lg border transition-colors max-w-[220px] ${
                    selected
                      ? 'border-blue-700 bg-blue-50/50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-semibold truncate">{p.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {p.status} · {p.channels.map((c) => CHANNEL_META[c].short).join('/')}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Gemini AI Copy Generator */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Gemini Copywriter</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Turn a short brief into hooks, captions, hashtags, and per-channel angles
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">gemini-4-hydrogen</span>
          </div>

          <div className="mt-4 space-y-3">
            <textarea
              value={aiBrief}
              onChange={(e) => setAiBrief(e.target.value)}
              rows={2}
              placeholder="Example: Launching our waterproof matte ceramic travel tumbler with 20% off first orders for commuters and coffee lovers..."
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
            />
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={aiTone}
                onChange={(e) => setAiTone(e.target.value)}
                aria-label="Brand tone"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-700"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    Tone: {t}
                  </option>
                ))}
              </select>
              <select
                value={aiObjective}
                onChange={(e) => setAiObjective(e.target.value)}
                aria-label="Campaign objective"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-700"
              >
                <option value="conversions">Goal: Conversions</option>
                <option value="awareness">Goal: Brand Awareness</option>
                <option value="traffic">Goal: Website Traffic</option>
                <option value="video_views">Goal: Short-Form Video Views</option>
              </select>
              <button
                type="button"
                onClick={handleGenerateWithGemini}
                disabled={aiLoading}
                className="ml-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {aiLoading ? 'Generating...' : 'Generate Package'}
              </button>
            </div>
            {aiError && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {aiError}
              </p>
            )}
          </div>
        </div>

        {/* Main Post Composer */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              {activePost ? 'Edit Post Creative' : 'New Post Creative'}
            </h2>
            {activePost && (
              <button
                type="button"
                onClick={() => onDeletePost(activePost.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-700 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>

          {/* Target Channels */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Target Channels
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_CHANNELS.map((ch) => {
                const active = channels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span>{CHANNEL_META[ch].label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Post Title
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summer Collection Launch"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Call to Action Button
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.ctaMax}
                value={callToAction}
                onChange={(e) => setCallToAction(e.target.value)}
                placeholder="Shop Collection"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Opening Hook / Headline
            </label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.hookMax}
              value={hook}
              onChange={(e) => setHook(e.target.value)}
              placeholder="The first line viewers read before scrolling..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">Primary Caption</label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {caption.length}/{BLUEPRINT_LIMITS.captionMax}
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={BLUEPRINT_LIMITS.captionMax}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write your ad body copy or post caption..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 leading-relaxed focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Hashtags (up to 15)
              </label>
              <input
                type="text"
                value={hashtagsInput}
                onChange={(e) => setHashtagsInput(e.target.value)}
                placeholder="#skincare #launch #reels"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Schedule Release (Optional)
              </label>
              <div className="relative">
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 font-mono focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>
          </div>

          {/* Studio Visual Asset Picker */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-xs font-medium text-slate-700">Creative Media Asset</p>
                <p className="text-[11px] text-slate-500">
                  Pick a studio creative or preview a local upload
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenMediaStudio(
                      mediaType === 'image' ? mediaUrl : STUDIO_CREATIVE_LIBRARY[0].url,
                      aspectRatio,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Clapperboard className="w-3.5 h-3.5" />
                  Open Media Studio
                </button>
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
                  {ASPECT_OPTIONS.map((ar) => (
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
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/webm"
                    onChange={handleLocalFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {STUDIO_CREATIVE_LIBRARY.map((asset) => {
                const selected = mediaType === 'image' && mediaUrl === asset.url;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      setMediaUrl(asset.url);
                      setMediaType('image');
                      setAspectRatio(asset.aspectRatio);
                    }}
                    title={asset.label}
                    className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                      selected ? 'border-blue-700' : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    <MediaFrame src={asset.url} alt={asset.label} className="w-full h-full" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSave('draft')}
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={() => handleSave('scheduled')}
                disabled={saving || !scheduledFor}
                title={scheduledFor ? 'Save as scheduled' : 'Pick a date and time first'}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Calendar className="w-3.5 h-3.5" />
                Schedule
              </button>
            </div>
            <button
              type="button"
              onClick={handlePublishNow}
              disabled={publishing}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {publishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              {publishing ? 'Dispatching...' : `Publish to ${channels.length} Channel${channels.length > 1 ? 's' : ''}`}
            </button>
          </div>

          {statusFeedback && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              {statusFeedback}
            </p>
          )}

          {publishReceipt && (
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">Dispatch Receipt</span>
                <span className="font-mono text-slate-500">{publishReceipt.receiptId}</span>
              </div>
              <div className="divide-y divide-slate-200/80">
                {publishReceipt.deliveries.map((d) => (
                  <div key={d.channel} className="py-2 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <span className="font-medium text-slate-900">
                        {CHANNEL_META[d.channel].label}
                      </span>
                      <span className="text-slate-500"> · {d.mode === 'live' ? 'Live API' : 'Sandbox Mode'}</span>
                      <p className="text-[11px] text-slate-500 mt-0.5">{d.detail}</p>
                    </div>
                    <span
                      className={`font-mono text-[11px] shrink-0 ${
                        d.status === 'error' ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {d.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Live Channel Preview Column */}
      <div className="xl:col-span-5 xl:sticky xl:top-24 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Live Placement Preview</h2>
              <p className="text-xs text-slate-500">
                {CHANNEL_META[previewChannel].label} · {CHANNEL_META[previewChannel].placement}
              </p>
            </div>
          </div>

          {/* Interactive Channel Switcher */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg mt-4">
            {ALL_CHANNELS.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setPreviewChannel(ch)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  previewChannel === ch
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {CHANNEL_META[ch].label}
              </button>
            ))}
          </div>

          {/* Simulated Native Platform Frame */}
          <div className="mt-5 border border-slate-200 rounded-xl overflow-hidden bg-white">
            {/* Platform Top Chrome */}
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center">
                  M
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    meridian.studio
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Sponsored · {CHANNEL_META[previewChannel].label}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-400">{aspectRatio}</span>
            </div>

            {/* Creative Media Frame (Image or Rendered/Uploaded Video) */}
            <div className={`relative w-full overflow-hidden bg-slate-900 ${previewAspectClass}`}>
              {mediaType === 'video' ? (
                <video
                  src={mediaUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  controls
                  className="w-full h-full object-cover"
                />
              ) : (
                <MediaFrame
                  src={mediaUrl}
                  alt={title || 'Ad creative preview'}
                  className="w-full h-full"
                />
              )}
              {previewChannel === 'tiktok' && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 text-white">
                  <p className="text-xs font-semibold">@meridian.studio · Sponsored</p>
                  <p className="text-xs mt-1 line-clamp-2 leading-relaxed">
                    {hook || caption || 'Your TikTok hook appears here.'}
                  </p>
                  <div className="mt-3 flex items-center justify-between bg-white text-slate-900 rounded-md px-3 py-2 text-xs font-semibold">
                    <span>{callToAction || 'Shop Now'}</span>
                    <span>→</span>
                  </div>
                </div>
              )}
            </div>

            {/* Platform Body / CTA Footer */}
            {previewChannel !== 'tiktok' && (
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {title || 'Your Ad Headline'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      meridianstudio.example
                    </p>
                  </div>
                  <span className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md whitespace-nowrap shrink-0">
                    {callToAction || 'Learn More'}
                  </span>
                </div>
                <div className="text-xs text-slate-800 leading-relaxed space-y-1.5">
                  {hook && <p className="font-semibold text-slate-900">{hook}</p>}
                  <p className="whitespace-pre-line text-slate-700">
                    {caption || 'Write your caption or generate a multi-channel package with Gemini.'}
                  </p>
                  {parsedHashtags.length > 0 && (
                    <p className="text-blue-700 pt-1">
                      {parsedHashtags.map((tag) => `#${tag}`).join(' ')}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Per-Channel Gemini Strategy Note */}
          {channelNotes && channelNotes[previewChannel] && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-900">
                Gemini {CHANNEL_META[previewChannel].label} Strategy Note
              </p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {channelNotes[previewChannel]}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

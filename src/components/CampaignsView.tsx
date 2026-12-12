import { useState } from 'react';
import {
  Check,
  FolderOpen,
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CHANNEL_META,
  type AdCampaign,
  type AspectRatioOption,
  type CampaignAsset,
  type CampaignDeliverable,
  type CampaignFolder,
  type CampaignObjective,
  type CampaignOptimizationPayload,
  type CampaignStatus,
  type CharacterBible,
  type ImportedMediaItem,
  type SocialChannel,
  type SocialPost,
} from '../types/studio';
import { MediaFrame } from './MediaFrame';
import { CampaignProjectFolderView } from './CampaignProjectFolderView';

interface CampaignsViewProps {
  campaigns: AdCampaign[];
  folders: CampaignFolder[];
  assets: CampaignAsset[];
  posts: SocialPost[];
  characters: CharacterBible[];
  importedMedia: ImportedMediaItem[];
  selectedFolderCampaignId: string | null;
  onSelectFolderCampaignId: (campaignId: string | null) => void;
  onCreateCampaign: (
    payload: Omit<AdCampaign, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ) => Promise<void>;
  onUpdateCampaignStatus: (campaignId: string, status: CampaignStatus) => Promise<void>;
  onUpdateCampaignBudget: (campaign: AdCampaign, newDailyBudget: number) => Promise<void>;
  onDeleteCampaign: (campaignId: string) => Promise<void>;
  onSaveFolderBrief: (
    campaignId: string,
    brief: string,
    visualDirection: string,
    brandNotes: string,
  ) => Promise<void>;
  onUpdateFolderCharacters: (campaignId: string, characterIds: string[]) => Promise<void>;
  onUpdateFolderDeliverables: (
    campaignId: string,
    deliverables: CampaignDeliverable[],
  ) => Promise<void>;
  onAddCampaignAsset: (
    asset: Omit<CampaignAsset, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ) => Promise<void>;
  onDeleteCampaignAsset: (assetId: string) => Promise<void>;
  onRegisterImportedMedia: (item: ImportedMediaItem) => void;
  onOpenAssetInImageStudio: (url: string, aspect: AspectRatioOption) => void;
  onOpenAssetInVideoStudio: (url: string, isVideo: boolean, aspect: AspectRatioOption) => void;
  onSendAssetToPostmaker: (url: string, mediaType: 'image' | 'video', aspect: AspectRatioOption) => void;
  onOpenPostInPostmaker: (postId: string) => void;
  onOpenCharacterBible: (characterId: string) => void;
  onDraftHookInPostmaker: (hookText: string) => void;
}

const ALL_CHANNELS: SocialChannel[] = ['instagram', 'tiktok', 'facebook', 'youtube'];
const STATUS_FILTERS: Array<{ value: 'all' | CampaignStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'draft', label: 'Draft' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_TEXT_CLASS: Record<CampaignStatus, string> = {
  active: 'text-emerald-700',
  paused: 'text-amber-700',
  draft: 'text-slate-600',
  completed: 'text-slate-500',
};

export function CampaignsView({
  campaigns,
  folders,
  assets,
  posts,
  characters,
  importedMedia,
  selectedFolderCampaignId,
  onSelectFolderCampaignId,
  onCreateCampaign,
  onUpdateCampaignStatus,
  onUpdateCampaignBudget,
  onDeleteCampaign,
  onSaveFolderBrief,
  onUpdateFolderCharacters,
  onUpdateFolderDeliverables,
  onAddCampaignAsset,
  onDeleteCampaignAsset,
  onRegisterImportedMedia,
  onOpenAssetInImageStudio,
  onOpenAssetInVideoStudio,
  onSendAssetToPostmaker,
  onOpenPostInPostmaker,
  onOpenCharacterBible,
  onDraftHookInPostmaker,
}: CampaignsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CampaignStatus>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | SocialChannel>('all');

  // Create modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newObjective, setNewObjective] = useState<CampaignObjective>('conversions');
  const [newChannels, setNewChannels] = useState<SocialChannel[]>(['instagram', 'tiktok']);
  const [newDailyBudget, setNewDailyBudget] = useState(250);
  const [newAudience, setNewAudience] = useState(
    'US/UK Interest & Lookalike 2% High-Intent Buyers, Ages 22-45',
  );
  const [newLinkedPostId, setNewLinkedPostId] = useState(posts[0]?.id || '');
  const [creating, setCreating] = useState(false);

  // Inline budget editing
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [editingBudgetValue, setEditingBudgetValue] = useState('');

  // Gemini Optimizer state
  const [optimizingId, setOptimizingId] = useState<string | null>(null);
  const [optimizationResult, setOptimizationResult] = useState<{
    campaignName: string;
    data: CampaignOptimizationPayload;
  } | null>(null);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);

  const filteredCampaigns = campaigns.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (channelFilter !== 'all' && !c.channels.includes(channelFilter)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.targetAudience.toLowerCase().includes(q) ||
        c.objective.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalDailyBudget = campaigns
    .filter((c) => c.status === 'active')
    .reduce((sum, c) => sum + c.dailyBudget, 0);

  const toggleNewChannel = (ch: SocialChannel) => {
    setNewChannels((prev) => {
      if (prev.includes(ch)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== ch);
      }
      return [...prev, ch];
    });
  };

  const handleCreateSubmit = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await onCreateCampaign({
        name: newName.trim().slice(0, BLUEPRINT_LIMITS.titleMax),
        objective: newObjective,
        channels: newChannels,
        status: 'active',
        dailyBudget: Math.min(
          BLUEPRINT_LIMITS.budgetMax,
          Math.max(BLUEPRINT_LIMITS.budgetMin, Number(newDailyBudget) || 50),
        ),
        totalSpend: 0,
        impressions: 0,
        clicks: 0,
        conversions: 0,
        roas: 0,
        targetAudience: newAudience.trim().slice(0, BLUEPRINT_LIMITS.audienceMax),
        linkedPostId: newLinkedPostId,
      });
      setNewName('');
      setNewDailyBudget(250);
      setShowCreateModal(false);
    } finally {
      setCreating(false);
    }
  };

  const handleOptimizeCampaign = async (campaign: AdCampaign) => {
    setOptimizeError(null);
    setOptimizingId(campaign.id);
    try {
      const resp = await fetch('/api/gemini/optimize-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: campaign.name,
          objective: campaign.objective,
          channels: campaign.channels,
          dailyBudget: campaign.dailyBudget,
          totalSpend: campaign.totalSpend,
          impressions: campaign.impressions,
          clicks: campaign.clicks,
          conversions: campaign.conversions,
          roas: campaign.roas,
          targetAudience: campaign.targetAudience,
        }),
      });
      const data = (await resp.json()) as CampaignOptimizationPayload & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Optimization request failed.');
      }
      setOptimizationResult({ campaignName: campaign.name, data });
    } catch (err) {
      setOptimizeError(err instanceof Error ? err.message : 'Unable to reach Gemini optimizer.');
    } finally {
      setOptimizingId(null);
    }
  };

  const activeFolderCampaign = selectedFolderCampaignId
    ? campaigns.find((c) => c.id === selectedFolderCampaignId) || null
    : null;

  if (activeFolderCampaign) {
    const folderData: CampaignFolder =
      folders.find((f) => f.campaignId === activeFolderCampaign.id) || {
        id: activeFolderCampaign.id,
        ownerId: activeFolderCampaign.ownerId,
        campaignId: activeFolderCampaign.id,
        brief: `Campaign brief for ${activeFolderCampaign.name}.`,
        visualDirection: 'Editorial framing aligned with target channel safe zones.',
        brandNotes: 'Standard disclosure and conversion offer guidelines.',
        assignedCharacterIds: [],
        deliverables: [],
        createdAtIso: activeFolderCampaign.createdAtIso,
        updatedAtIso: activeFolderCampaign.updatedAtIso,
      };

    return (
      <CampaignProjectFolderView
        campaign={activeFolderCampaign}
        folder={folderData}
        assets={assets}
        posts={posts}
        characters={characters}
        importedMedia={importedMedia}
        onBack={() => onSelectFolderCampaignId(null)}
        onUpdateCampaignStatus={onUpdateCampaignStatus}
        onSaveFolderBrief={onSaveFolderBrief}
        onUpdateFolderCharacters={onUpdateFolderCharacters}
        onUpdateFolderDeliverables={onUpdateFolderDeliverables}
        onAddCampaignAsset={onAddCampaignAsset}
        onDeleteCampaignAsset={onDeleteCampaignAsset}
        onRegisterImportedMedia={onRegisterImportedMedia}
        onOpenAssetInImageStudio={onOpenAssetInImageStudio}
        onOpenAssetInVideoStudio={onOpenAssetInVideoStudio}
        onSendAssetToPostmaker={onSendAssetToPostmaker}
        onOpenPostInPostmaker={onOpenPostInPostmaker}
        onDraftPostForCampaign={(camp) =>
          onDraftHookInPostmaker(`Campaign creative for ${camp.name} (${camp.objective.replace('_', ' ')}): `)
        }
        onOpenCharacterBible={onOpenCharacterBible}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search campaigns or audiences..."
              className="w-full pl-9 pr-3 py-2 text-xs text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === f.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | SocialChannel)}
            aria-label="Filter by channel"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-700"
          >
            <option value="all">All Channels</option>
            {ALL_CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {CHANNEL_META[ch].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] text-slate-500">Active Daily Cap</p>
            <p className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
              ${totalDailyBudget.toLocaleString('en-US')}/day
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Campaign
          </button>
        </div>
      </div>

      {optimizeError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-4"
        >
          <span>{optimizeError}</span>
          <button
            type="button"
            onClick={() => setOptimizeError(null)}
            className="text-red-700 hover:text-red-900"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Gemini Campaign Audit Output */}
      {optimizationResult && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs font-medium text-blue-700">Gemini Media Buyer Audit</p>
              <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                {optimizationResult.campaignName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOptimizationResult(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Close audit panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{optimizationResult.data.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            <div>
              <p className="text-xs font-semibold text-slate-900">Budget Allocation</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {optimizationResult.data.budgetRecommendation}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900">Audience Refinement</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {optimizationResult.data.audienceAdjustment}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900">Priority Scale Channel</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {optimizationResult.data.priorityChannel}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-900 mb-2.5">
              Recommended A/B Creative Hooks
            </p>
            <div className="divide-y divide-slate-100">
              {optimizationResult.data.testHooks.map((h, idx) => (
                <div
                  key={idx}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <p className="text-xs text-slate-800 flex-1 min-w-[220px]">
                    <span className="font-mono text-slate-400 mr-2">0{idx + 1}.</span>
                    {h}
                  </p>
                  <button
                    type="button"
                    onClick={() => onDraftHookInPostmaker(h)}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                  >
                    Draft in Postmaker →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Campaign Project Folders Grid */}
      {filteredCampaigns.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Campaign Project Folders
            </h2>
            <p className="text-xs text-slate-500">
              Open any folder to manage its asset vault, character cast, brief, and deliverables
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {filteredCampaigns.map((camp) => {
              const campAssets = assets.filter((a) => a.campaignId === camp.id);
              const campFolder = folders.find((f) => f.campaignId === camp.id);
              const castCount = campFolder?.assignedCharacterIds.length || 0;
              const delTotal = campFolder?.deliverables.length || 0;
              const delDone = campFolder?.deliverables.filter((d) => d.done).length || 0;
              const previewThumbs = campAssets.slice(0, 3);

              return (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => onSelectFolderCampaignId(camp.id)}
                  className="bg-white border border-slate-200 hover:border-blue-700 rounded-xl p-4 text-left transition-colors flex flex-col justify-between gap-4 group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <FolderOpen className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                      <span
                        className={`text-[11px] font-medium ${STATUS_TEXT_CLASS[camp.status]}`}
                      >
                        {camp.status.charAt(0).toUpperCase() + camp.status.slice(1)}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-800 line-clamp-2">
                        {camp.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-1 truncate">
                        {camp.channels.map((c) => CHANNEL_META[c].short).join(' · ')} /{' '}
                        {camp.objective.replace('_', ' ')}
                      </p>
                    </div>

                    {/* Asset Thumbnail Strip */}
                    <div className="grid grid-cols-3 gap-1.5">
                      {previewThumbs.length > 0 ? (
                        previewThumbs.map((asset) => (
                          <div
                            key={asset.id}
                            className="aspect-square rounded-md overflow-hidden bg-slate-100"
                          >
                            {asset.assetType === 'video' ? (
                              <video
                                src={asset.mediaUrl}
                                muted
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <MediaFrame
                                src={asset.mediaUrl}
                                alt={asset.name}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="col-span-3 h-14 rounded-md bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                          Empty asset vault
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                    <span>
                      {campAssets.length} assets · {castCount} cast
                    </span>
                    <span>
                      {delDone}/{delTotal} tasks
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* High-Density Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredCampaigns.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-slate-800">No campaigns match your filters</p>
            <p className="text-xs text-slate-500 mt-1">
              Clear your filters or launch a new paid campaign across Instagram, TikTok, Facebook, and YouTube.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setChannelFilter('all');
              }}
              className="mt-4 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-5">Campaign & Channels</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Daily Budget</th>
                  <th className="py-3 px-4 text-right">Spend</th>
                  <th className="py-3 px-4 text-right">Impressions</th>
                  <th className="py-3 px-4 text-right">CTR</th>
                  <th className="py-3 px-4 text-right">Conv.</th>
                  <th className="py-3 px-4 text-right">ROAS</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredCampaigns.map((camp) => {
                  const ctr =
                    camp.impressions > 0 ? ((camp.clicks / camp.impressions) * 100).toFixed(2) : '0.00';
                  const isEditingBudget = editingBudgetId === camp.id;
                  const isTerminal = camp.status === 'completed';

                  return (
                    <tr key={camp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 max-w-[300px]">
                        <p className="font-semibold text-slate-900 truncate">{camp.name}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {camp.channels.map((c) => CHANNEL_META[c].label).join(' · ')} /{' '}
                          {camp.objective.replace('_', ' ')}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-medium ${STATUS_TEXT_CLASS[camp.status]}`}>
                          {camp.status.charAt(0).toUpperCase() + camp.status.slice(1)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEditingBudget ? (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min={BLUEPRINT_LIMITS.budgetMin}
                              max={BLUEPRINT_LIMITS.budgetMax}
                              value={editingBudgetValue}
                              onChange={(e) => setEditingBudgetValue(e.target.value)}
                              className="w-20 px-2 py-1 text-right text-xs border border-blue-700 rounded-md focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const parsed = Number(editingBudgetValue);
                                if (!Number.isNaN(parsed) && parsed >= BLUEPRINT_LIMITS.budgetMin) {
                                  await onUpdateCampaignBudget(camp, parsed);
                                }
                                setEditingBudgetId(null);
                              }}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                              aria-label="Save budget"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBudgetId(null)}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded"
                              aria-label="Cancel budget edit"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isTerminal}
                            onClick={() => {
                              setEditingBudgetId(camp.id);
                              setEditingBudgetValue(String(camp.dailyBudget));
                            }}
                            className="text-slate-900 hover:text-blue-700 underline-offset-2 hover:underline disabled:no-underline disabled:text-slate-400"
                            title={isTerminal ? 'Completed campaigns are locked' : 'Click to adjust daily budget'}
                          >
                            ${camp.dailyBudget.toLocaleString('en-US')}
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        ${camp.totalSpend.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {camp.impressions.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {ctr}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {camp.conversions.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {camp.roas.toFixed(2)}x
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectFolderCampaignId(camp.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                          >
                            <FolderOpen className="w-3 h-3" />
                            Folder
                          </button>
                          {!isTerminal && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCampaignStatus(
                                  camp.id,
                                  camp.status === 'active' ? 'paused' : 'active',
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
                            >
                              {camp.status === 'active' ? (
                                <>
                                  <Pause className="w-3 h-3" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  Activate
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOptimizeCampaign(camp)}
                            disabled={optimizingId === camp.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-md transition-colors"
                          >
                            {optimizingId === camp.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3" />
                            )}
                            Audit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCampaign(camp.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded-md transition-colors"
                            aria-label={`Delete ${camp.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Campaign Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">Launch New Ad Campaign</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Campaign Name
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.titleMax}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Q1 Core Product Scaling — Multi-Channel"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ad Placements
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_CHANNELS.map((ch) => {
                    const selected = newChannels.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => toggleNewChannel(ch)}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                          selected
                            ? 'border-blue-700 bg-blue-50 text-blue-900'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {CHANNEL_META[ch].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Objective
                  </label>
                  <select
                    value={newObjective}
                    onChange={(e) => setNewObjective(e.target.value as CampaignObjective)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                  >
                    <option value="conversions">Conversions</option>
                    <option value="awareness">Awareness</option>
                    <option value="traffic">Website Traffic</option>
                    <option value="video_views">Video Views</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Daily Budget (USD)
                  </label>
                  <input
                    type="number"
                    min={BLUEPRINT_LIMITS.budgetMin}
                    max={BLUEPRINT_LIMITS.budgetMax}
                    value={newDailyBudget}
                    onChange={(e) => setNewDailyBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Target Audience
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.audienceMax}
                  value={newAudience}
                  onChange={(e) => setNewAudience(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Linked Creative Post
                </label>
                <select
                  value={newLinkedPostId}
                  onChange={(e) => setNewLinkedPostId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                >
                  <option value="">None selected</option>
                  {posts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateSubmit}
                disabled={creating || !newName.trim()}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg"
              >
                {creating ? 'Creating...' : 'Create Campaign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

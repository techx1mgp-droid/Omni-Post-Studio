import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Clapperboard,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  PenSquare,
  Plus,
  Save,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { STUDIO_CREATIVE_LIBRARY } from '../data/demoWorkspace';
import {
  BLUEPRINT_LIMITS,
  CHANNEL_META,
  type AdCampaign,
  type AspectRatioOption,
  type CampaignAsset,
  type CampaignAssetType,
  type CampaignDeliverable,
  type CampaignFolder,
  type CampaignStatus,
  type CharacterBible,
  type ImportedMediaItem,
  type SocialPost,
} from '../types/studio';
import { MediaFrame } from './MediaFrame';

type FolderSubTab = 'assets' | 'posts' | 'cast' | 'brief';

interface CampaignProjectFolderViewProps {
  campaign: AdCampaign;
  folder: CampaignFolder;
  assets: CampaignAsset[];
  posts: SocialPost[];
  characters: CharacterBible[];
  importedMedia: ImportedMediaItem[];
  onBack: () => void;
  onUpdateCampaignStatus: (campaignId: string, status: CampaignStatus) => Promise<void>;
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
  onDraftPostForCampaign: (campaign: AdCampaign) => void;
  onOpenCharacterBible: (characterId: string) => void;
}

function guessAspectRatio(w: number, h: number): AspectRatioOption {
  if (!w || !h) return '4:5';
  const ratio = w / h;
  if (ratio > 1.35) return '16:9';
  if (ratio < 0.68) return '9:16';
  if (ratio < 0.9) return '4:5';
  return '1:1';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CampaignProjectFolderView({
  campaign,
  folder,
  assets,
  posts,
  characters,
  importedMedia,
  onBack,
  onUpdateCampaignStatus,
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
  onDraftPostForCampaign,
  onOpenCharacterBible,
}: CampaignProjectFolderViewProps) {
  const [subTab, setSubTab] = useState<FolderSubTab>('assets');
  const [assetFilter, setAssetFilter] = useState<'all' | CampaignAssetType>('all');
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);

  // Brief editing state
  const [brief, setBrief] = useState(folder.brief);
  const [visualDirection, setVisualDirection] = useState(folder.visualDirection);
  const [brandNotes, setBrandNotes] = useState(folder.brandNotes);
  const [savingBrief, setSavingBrief] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Deliverable creation
  const [newDeliverableLabel, setNewDeliverableLabel] = useState('');
  const [newDeliverableRole, setNewDeliverableRole] = useState('Creative');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBrief(folder.brief);
    setVisualDirection(folder.visualDirection);
    setBrandNotes(folder.brandNotes);
  }, [folder.brief, folder.visualDirection, folder.brandNotes, folder.campaignId]);

  const campaignAssets = assets.filter((a) => a.campaignId === campaign.id);
  const filteredAssets = campaignAssets.filter((a) =>
    assetFilter === 'all' ? true : a.assetType === assetFilter,
  );
  const linkedPosts = posts.filter(
    (p) =>
      p.id === campaign.linkedPostId ||
      p.title.toLowerCase().includes(campaign.name.split('—')[0].trim().toLowerCase().slice(0, 10)),
  );
  const assignedCharacters = characters.filter((c) =>
    folder.assignedCharacterIds.includes(c.id),
  );
  const completedDeliverables = folder.deliverables.filter((d) => d.done).length;

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3200);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      showToast('Please select an image (PNG, JPG, WebP) or video (MP4, WebM, MOV) file.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    let dimensions = isVideo ? '1080x1920' : '1080x1350';
    let aspect: AspectRatioOption = isVideo ? '9:16' : '4:5';
    let durationSec = 0;

    if (isImage) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          dimensions = `${img.naturalWidth}x${img.naturalHeight}`;
          aspect = guessAspectRatio(img.naturalWidth, img.naturalHeight);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = objectUrl;
      });
    } else {
      await new Promise<void>((resolve) => {
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        vid.onloadedmetadata = () => {
          dimensions = `${vid.videoWidth || 1080}x${vid.videoHeight || 1920}`;
          aspect = guessAspectRatio(vid.videoWidth, vid.videoHeight);
          durationSec = Math.round(vid.duration || 0);
          resolve();
        };
        vid.onerror = () => resolve();
        vid.src = objectUrl;
      });
    }

    onRegisterImportedMedia({
      id: `imp_${Date.now()}`,
      name: file.name,
      mediaType: isVideo ? 'video' : 'image',
      url: objectUrl,
      aspectRatio: aspect,
      dimensions,
      durationSec,
      sizeLabel: formatBytes(file.size),
      importedAtIso: new Date().toISOString(),
    });

    await onAddCampaignAsset({
      campaignId: campaign.id,
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
      assetType: isVideo ? 'video' : 'image',
      source: 'imported',
      mediaUrl: objectUrl,
      aspectRatio: aspect,
      dimensions,
      durationSec,
      notes: `Imported ${isVideo ? 'video' : 'image'} (${formatBytes(file.size)})`,
      tags: ['imported', isVideo ? 'video' : 'still'],
    });
    showToast(`Imported "${file.name}" into this campaign folder.`);
  };

  const handleSaveBriefClick = async () => {
    setSavingBrief(true);
    try {
      await onSaveFolderBrief(campaign.id, brief, visualDirection, brandNotes);
      showToast('Project folder brief & direction saved.');
    } finally {
      setSavingBrief(false);
    }
  };

  const handleToggleCharacter = async (charId: string) => {
    const exists = folder.assignedCharacterIds.includes(charId);
    const next = exists
      ? folder.assignedCharacterIds.filter((id) => id !== charId)
      : [...folder.assignedCharacterIds, charId];
    await onUpdateFolderCharacters(campaign.id, next);
    showToast(exists ? 'Character removed from campaign folder.' : 'Character cast in campaign folder.');
  };

  const handleToggleDeliverable = async (delId: string) => {
    const next = folder.deliverables.map((d) =>
      d.id === delId ? { ...d, done: !d.done } : d,
    );
    await onUpdateFolderDeliverables(campaign.id, next);
  };

  const handleAddDeliverable = async () => {
    if (!newDeliverableLabel.trim()) return;
    const next: CampaignDeliverable[] = [
      ...folder.deliverables,
      {
        id: `del_${Date.now()}`,
        label: newDeliverableLabel.trim().slice(0, 120),
        done: false,
        ownerRole: newDeliverableRole.trim().slice(0, 40) || 'Creative',
      },
    ];
    setNewDeliverableLabel('');
    await onUpdateFolderDeliverables(campaign.id, next);
  };

  const handleDeleteDeliverable = async (delId: string) => {
    const next = folder.deliverables.filter((d) => d.id !== delId);
    await onUpdateFolderDeliverables(campaign.id, next);
  };

  return (
    <div className="space-y-6">
      {/* Top Folder Breadcrumb & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to All Ad Campaign Projects
            </button>

            <div className="flex items-center gap-2.5">
              <FolderOpen className="w-5 h-5 text-blue-700 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900 truncate">{campaign.name}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={
                  campaign.status === 'active'
                    ? 'text-emerald-700 font-medium'
                    : campaign.status === 'paused'
                      ? 'text-amber-700 font-medium'
                      : 'text-slate-600 font-medium'
                }
              >
                {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{campaign.channels.map((c) => CHANNEL_META[c].label).join(' / ')}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{campaign.objective.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-md">{campaign.targetAudience}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Video / Image
            </button>
            <button
              type="button"
              onClick={() => onDraftPostForCampaign(campaign)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <PenSquare className="w-3.5 h-3.5" />
              New Campaign Post
            </button>
            {campaign.status !== 'completed' && (
              <button
                type="button"
                onClick={() =>
                  void onUpdateCampaignStatus(
                    campaign.id,
                    campaign.status === 'active' ? 'paused' : 'active',
                  )
                }
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                {campaign.status === 'active' ? 'Pause Delivery' : 'Activate'}
              </button>
            )}
          </div>
        </div>

        {/* Folder Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-4 border-t border-slate-100">
          <div>
            <p className="text-[11px] text-slate-500">Daily Budget Cap</p>
            <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              ${campaign.dailyBudget.toLocaleString('en-US')}/d
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Spend / ROAS</p>
            <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              ${campaign.totalSpend.toLocaleString('en-US')} · {campaign.roas.toFixed(2)}x
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Project Assets</p>
            <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {campaignAssets.length} files
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Cast Characters</p>
            <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {assignedCharacters.length} bibles
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Deliverables</p>
            <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {completedDeliverables}/{folder.deliverables.length} complete
            </p>
          </div>
        </div>

        {/* Folder Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'assets', label: `Asset Vault (${campaignAssets.length})`, icon: Layers },
                { id: 'posts', label: `Posts (${linkedPosts.length})`, icon: PenSquare },
                { id: 'cast', label: `Cast & Bibles (${assignedCharacters.length})`, icon: Users },
                { id: 'brief', label: 'Brief & Deliverables', icon: FileText },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    subTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {statusMessage && (
            <p className="text-xs font-medium text-emerald-700">{statusMessage}</p>
          )}
        </div>
      </div>

      {/* TAB 1: ASSET VAULT */}
      {subTab === 'assets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All Assets' },
                  { id: 'image', label: 'Images' },
                  { id: 'video', label: 'Videos' },
                  { id: 'reference', label: 'Character Refs' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAssetFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    assetFilter === f.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLibraryPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add from Studio Library
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload File
              </button>
            </div>
          </div>

          {showLibraryPicker && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-900">
                  Add Existing Studio Creative or Session Import to this Folder
                </p>
                <button
                  type="button"
                  onClick={() => setShowLibraryPicker(false)}
                  className="text-xs text-slate-500 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  ...STUDIO_CREATIVE_LIBRARY.map((s) => ({
                    id: s.id,
                    name: s.label,
                    url: s.url,
                    aspect: s.aspectRatio,
                    type: 'image' as const,
                    source: 'studio' as const,
                  })),
                  ...importedMedia.map((m) => ({
                    id: m.id,
                    name: m.name,
                    url: m.url,
                    aspect: m.aspectRatio,
                    type: m.mediaType,
                    source: 'imported' as const,
                  })),
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={async () => {
                      await onAddCampaignAsset({
                        campaignId: campaign.id,
                        name: item.name,
                        assetType: item.type,
                        source: item.source,
                        mediaUrl: item.url,
                        aspectRatio: item.aspect,
                        dimensions: item.aspect === '16:9' ? '1920x1080' : '1080x1350',
                        durationSec: 0,
                        notes: 'Added from Meridian library',
                        tags: [item.source, item.type],
                      });
                      setShowLibraryPicker(false);
                      showToast(`Added "${item.name}" to campaign folder.`);
                    }}
                    className="text-left p-2.5 border border-slate-200 hover:border-blue-700 rounded-lg transition-colors flex items-center gap-3"
                  >
                    <div className="w-12 h-12 rounded-md overflow-hidden bg-slate-100 shrink-0">
                      {item.type === 'video' ? (
                        <video src={item.url} className="w-full h-full object-cover" muted />
                      ) : (
                        <MediaFrame src={item.url} alt={item.name} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.type} · {item.aspect}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredAssets.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl py-14 px-6 text-center">
              <p className="text-sm font-medium text-slate-900">No assets in this view yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Import a local video or image file, or pull a character reference into this campaign folder.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                <Upload className="w-3.5 h-3.5" />
                Import First Asset
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAssets.map((asset) => {
                const isVideo = asset.assetType === 'video';
                return (
                  <div
                    key={asset.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden relative">
                        {isVideo ? (
                          <video
                            src={asset.mediaUrl}
                            controls
                            playsInline
                            className="w-full h-full object-cover bg-slate-950"
                          />
                        ) : (
                          <MediaFrame
                            src={asset.mediaUrl}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>

                      <div className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {asset.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => void onDeleteCampaignAsset(asset.id)}
                            className="text-slate-400 hover:text-red-700 p-1 shrink-0"
                            aria-label={`Remove ${asset.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {asset.assetType.toUpperCase()} · {asset.aspectRatio} · {asset.dimensions}
                          {asset.durationSec > 0 ? ` · ${asset.durationSec}s` : ''}
                        </p>

                        {asset.notes && (
                          <p className="text-xs text-slate-600 line-clamp-2 pt-1">{asset.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      {isVideo ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAssetInVideoStudio(asset.mediaUrl, true, asset.aspectRatio)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                        >
                          <Video className="w-3 h-3" />
                          Trim in Video Studio
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAssetInImageStudio(asset.mediaUrl, asset.aspectRatio)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                          >
                            <ImageIcon className="w-3 h-3" />
                            Edit Image
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAssetInVideoStudio(asset.mediaUrl, false, asset.aspectRatio)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                          >
                            <Film className="w-3 h-3" />
                            Animate
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onSendAssetToPostmaker(
                            asset.mediaUrl,
                            isVideo ? 'video' : 'image',
                            asset.aspectRatio,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap ml-auto"
                      >
                        Use in Post
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LINKED POSTS */}
      {subTab === 'posts' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {linkedPosts.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-900">No posts linked to this folder yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Draft a multi-channel post tailored to this campaign’s placements and offer.
              </p>
              <button
                type="button"
                onClick={() => onDraftPostForCampaign(campaign)}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                Draft First Campaign Post
              </button>
            </div>
          ) : (
            linkedPosts.map((post) => (
              <div
                key={post.id}
                className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                    <MediaFrame
                      src={post.mediaUrl}
                      alt={post.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">{post.title}</h3>
                    <p className="text-xs text-slate-600 truncate mt-0.5">{post.hook}</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {post.channels.map((c) => CHANNEL_META[c].label).join(' · ')} / {post.aspectRatio} /{' '}
                      <span className="capitalize font-medium text-slate-700">{post.status}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPostInPostmaker(post.id)}
                  className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0"
                >
                  Open in Postmaker →
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: CAST & CHARACTER BIBLES */}
      {subTab === 'cast' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {assignedCharacters.map((char) => (
              <div
                key={char.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex gap-4 items-start"
              >
                <div className="w-24 aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 shrink-0">
                  <MediaFrame
                    src={char.primaryImageUrl}
                    alt={char.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{char.name}</h3>
                    <p className="text-xs text-slate-500">
                      {char.role} · {char.archetype}
                    </p>
                  </div>
                  <p className="text-[11px] font-mono text-slate-700 tabular-nums">
                    Master Seed: {char.masterSeed} · {char.referenceSheets.length} ref frames
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{char.consistencyPrompt}</p>
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenCharacterBible(char.id)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                    >
                      Open Character Bible
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAssetInVideoStudio(char.primaryImageUrl, false, '9:16')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap"
                    >
                      <Clapperboard className="w-3 h-3" />
                      Animate Ref
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleCharacter(char.id)}
                      className="text-xs text-slate-500 hover:text-red-700 ml-auto"
                    >
                      Unassign
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Assign Characters from Database
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {characters.map((ch) => {
                const isCast = folder.assignedCharacterIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => void handleToggleCharacter(ch.id)}
                    className={`p-3 rounded-lg border text-left transition-colors flex items-center gap-3 ${
                      isCast
                        ? 'border-blue-700 bg-blue-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-md overflow-hidden bg-slate-100 shrink-0">
                      <MediaFrame
                        src={ch.primaryImageUrl}
                        alt={ch.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">{ch.name}</p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        Seed {ch.masterSeed}
                      </p>
                    </div>
                    {isCast && <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BRIEF & DELIVERABLES */}
      {subTab === 'brief' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Campaign Creative Brief & Art Direction
              </h3>
              <button
                type="button"
                onClick={() => void handleSaveBriefClick()}
                disabled={savingBrief}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {savingBrief ? 'Saving...' : 'Save Brief'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Core Messaging Brief
              </label>
              <textarea
                rows={4}
                maxLength={BLUEPRINT_LIMITS.briefMax}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Visual & Motion Direction
              </label>
              <textarea
                rows={3}
                maxLength={BLUEPRINT_LIMITS.directionMax}
                value={visualDirection}
                onChange={(e) => setVisualDirection(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Brand Guardrails & Compliance Notes
              </label>
              <textarea
                rows={3}
                maxLength={BLUEPRINT_LIMITS.directionMax}
                value={brandNotes}
                onChange={(e) => setBrandNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Production Deliverables</h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {completedDeliverables}/{folder.deliverables.length} done
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {folder.deliverables.map((del) => (
                <div key={del.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleDeliverable(del.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    {del.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium truncate ${
                          del.done ? 'line-through text-slate-400' : 'text-slate-800'
                        }`}
                      >
                        {del.label}
                      </p>
                      <p className="text-[11px] text-slate-500">{del.ownerRole}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteDeliverable(del.id)}
                    className="text-slate-400 hover:text-red-700 p-1 shrink-0"
                    aria-label={`Remove ${del.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <input
                type="text"
                value={newDeliverableLabel}
                onChange={(e) => setNewDeliverableLabel(e.target.value)}
                placeholder="Add deliverable (e.g. 9:16 TikTok Spark Cut)..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDeliverableRole}
                  onChange={(e) => setNewDeliverableRole(e.target.value)}
                  placeholder="Role (e.g. Motion Lead)"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
                />
                <button
                  type="button"
                  onClick={() => void handleAddDeliverable()}
                  disabled={!newDeliverableLabel.trim()}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

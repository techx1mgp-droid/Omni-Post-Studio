import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  BookUser,
  Clapperboard,
  Cloud,
  Database,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  PenSquare,
  Plug,
  Plus,
} from 'lucide-react';
import {
  INITIAL_DEMO_ASSETS,
  INITIAL_DEMO_CAMPAIGNS,
  INITIAL_DEMO_CHARACTERS,
  INITIAL_DEMO_FOLDERS,
  INITIAL_DEMO_POSTS,
  STUDIO_CREATIVE_LIBRARY,
} from './data/demoWorkspace';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  createCloudCampaign,
  createCloudCampaignAsset,
  createCloudCharacter,
  createCloudPost,
  deleteCloudCampaign,
  deleteCloudCampaignAsset,
  deleteCloudCharacter,
  deleteCloudPost,
  seedStarterWorkspace,
  subscribeUserCampaignAssets,
  subscribeUserCampaignFolders,
  subscribeUserCampaigns,
  subscribeUserCharacters,
  subscribeUserPosts,
  updateCloudCampaignConfig,
  updateCloudCampaignStatus,
  updateCloudCharacterLinks,
  updateCloudCharacterProfile,
  updateCloudCharacterReferences,
  updateCloudPostContent,
  updateCloudPostStatus,
  upsertCloudCampaignFolder,
} from './lib/firestoreStore';
import type {
  AdCampaign,
  AiRoutingPreference,
  AspectRatioOption,
  CampaignAsset,
  CampaignDeliverable,
  CampaignFolder,
  CampaignStatus,
  CharacterBible,
  ImportedMediaItem,
  IntegrationsStatusResponse,
  SocialPost,
  WorkspaceTab,
} from './types/studio';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { PostmakerView } from './components/PostmakerView';
import { MediaStudioView } from './components/media/MediaStudioView';
import { CampaignsView } from './components/CampaignsView';
import { CharacterBibleView } from './components/CharacterBibleView';
import { IntegrationsView } from './components/IntegrationsView';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'postmaker', label: 'Postmaker Studio', icon: PenSquare },
  { id: 'media', label: 'Media Studio', icon: Clapperboard },
  { id: 'campaigns', label: 'Campaign Folders', icon: Megaphone },
  { id: 'characters', label: 'Character Bibles', icon: BookUser },
  { id: 'integrations', label: 'APIs & OmniRoute', icon: Plug },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  overview: 'Overview',
  postmaker: 'Postmaker Studio',
  media: 'Media & AI Creative Studio',
  campaigns: 'Ad Campaigns & Project Folders',
  characters: 'Character Bibles & Seed Database',
  integrations: 'Channel APIs & OmniRoute Gateways',
};

function MeridianWorkspace() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [seedingCloud, setSeedingCloud] = useState(false);

  // Demo state (instant interactive preview before sign-in)
  const [demoPosts, setDemoPosts] = useState<SocialPost[]>(INITIAL_DEMO_POSTS);
  const [demoCampaigns, setDemoCampaigns] = useState<AdCampaign[]>(INITIAL_DEMO_CAMPAIGNS);
  const [demoFolders, setDemoFolders] = useState<CampaignFolder[]>(INITIAL_DEMO_FOLDERS);
  const [demoAssets, setDemoAssets] = useState<CampaignAsset[]>(INITIAL_DEMO_ASSETS);
  const [demoCharacters, setDemoCharacters] = useState<CharacterBible[]>(INITIAL_DEMO_CHARACTERS);

  // Cloud Firestore state (when signed in)
  const [cloudPosts, setCloudPosts] = useState<SocialPost[]>([]);
  const [cloudCampaigns, setCloudCampaigns] = useState<AdCampaign[]>([]);
  const [cloudFolders, setCloudFolders] = useState<CampaignFolder[]>([]);
  const [cloudAssets, setCloudAssets] = useState<CampaignAsset[]>([]);
  const [cloudCharacters, setCloudCharacters] = useState<CharacterBible[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);

  // Session Imported Media Tray (local blob URLs for images & videos)
  const [importedMedia, setImportedMedia] = useState<ImportedMediaItem[]>([]);

  // Active AI Gateway routing preference (non-secret; keys stay on server)
  const [aiRouting, setAiRouting] = useState<AiRoutingPreference>({
    provider: 'auto',
    modelOverride: '',
  });

  // Cross-workspace selection & handoffs
  const [activePostId, setActivePostId] = useState<string | null>(INITIAL_DEMO_POSTS[0].id);
  const [selectedFolderCampaignId, setSelectedFolderCampaignId] = useState<string | null>(null);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(
    INITIAL_DEMO_CHARACTERS[0].id,
  );
  const [prefillHook, setPrefillHook] = useState<string | null>(null);
  const [mediaStudioSeed, setMediaStudioSeed] = useState<{
    imageUrl: string;
    aspectRatio: AspectRatioOption;
    mode?: 'image' | 'video';
    videoClipUrl?: string | null;
    promptHint?: string;
  }>({
    imageUrl: STUDIO_CREATIVE_LIBRARY[0].url,
    aspectRatio: '4:5',
    mode: 'image',
    videoClipUrl: null,
  });
  const [injectedMedia, setInjectedMedia] = useState<{
    url: string;
    mediaType: 'image' | 'video';
    aspectRatio: AspectRatioOption;
  } | null>(null);
  const [injectedCopy, setInjectedCopy] = useState<{
    title: string;
    hook: string;
    caption: string;
    callToAction: string;
    hashtags: string[];
  } | null>(null);

  // Server integration readiness
  const [integrationsStatus, setIntegrationsStatus] = useState<IntegrationsStatusResponse | null>(
    null,
  );
  const [loadingIntegrations, setLoadingIntegrations] = useState(false);

  const isCloudMode = Boolean(user);
  const posts = isCloudMode ? cloudPosts : demoPosts;
  const campaigns = isCloudMode ? cloudCampaigns : demoCampaigns;
  const folders = isCloudMode ? cloudFolders : demoFolders;
  const assets = isCloudMode ? cloudAssets : demoAssets;
  const characters = isCloudMode ? cloudCharacters : demoCharacters;

  const refreshIntegrations = useCallback(async () => {
    setLoadingIntegrations(true);
    try {
      const resp = await fetch('/api/integrations/status', { credentials: 'include' });
      if (resp.ok) {
        const data = (await resp.json()) as IntegrationsStatusResponse;
        setIntegrationsStatus(data);
      }
    } catch {
      // Keep previous status if transient network error
    } finally {
      setLoadingIntegrations(false);
    }
  }, []);

  useEffect(() => {
    void refreshIntegrations();
  }, [refreshIntegrations]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setCloudError(null);
      if (!nextUser) {
        setCloudPosts([]);
        setCloudCampaigns([]);
        setCloudFolders([]);
        setCloudAssets([]);
        setCloudCharacters([]);
        setCloudLoaded(false);
        setActivePostId(INITIAL_DEMO_POSTS[0].id);
        setSelectedCharacterId(INITIAL_DEMO_CHARACTERS[0].id);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    let postsReady = false;
    let campaignsReady = false;
    const markReady = () => {
      if (postsReady && campaignsReady) setCloudLoaded(true);
    };

    const unsubPosts = subscribeUserPosts(
      uid,
      (items) => {
        setCloudPosts(items);
        postsReady = true;
        markReady();
      },
      (err) => setCloudError(err.message),
    );
    const unsubCampaigns = subscribeUserCampaigns(
      uid,
      (items) => {
        setCloudCampaigns(items);
        campaignsReady = true;
        markReady();
      },
      (err) => setCloudError(err.message),
    );
    const unsubFolders = subscribeUserCampaignFolders(
      uid,
      (items) => setCloudFolders(items),
      (err) => setCloudError(err.message),
    );
    const unsubAssets = subscribeUserCampaignAssets(
      uid,
      (items) => setCloudAssets(items),
      (err) => setCloudError(err.message),
    );
    const unsubCharacters = subscribeUserCharacters(
      uid,
      (items) => setCloudCharacters(items),
      (err) => setCloudError(err.message),
    );

    return () => {
      unsubPosts();
      unsubCampaigns();
      unsubFolders();
      unsubAssets();
      unsubCharacters();
    };
  }, [authReady, uid]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoadStarterCloudData = async () => {
    if (!uid) return;
    setSeedingCloud(true);
    setCloudError(null);
    try {
      await seedStarterWorkspace(uid);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Failed to load starter workspace.');
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleRegisterImportedMedia = (item: ImportedMediaItem) => {
    setImportedMedia((prev) => [item, ...prev].slice(0, 30));
  };

  // Post CRUD handlers
  const handleSavePost = async (
    postId: string | null,
    payload: Omit<SocialPost, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ): Promise<SocialPost> => {
    const nowIso = new Date().toISOString();
    if (isCloudMode && uid) {
      if (postId && cloudPosts.some((p) => p.id === postId)) {
        await updateCloudPostContent(postId, {
          title: payload.title,
          hook: payload.hook,
          caption: payload.caption,
          callToAction: payload.callToAction,
          hashtags: payload.hashtags,
          channels: payload.channels,
          mediaUrl: payload.mediaUrl,
          aspectRatio: payload.aspectRatio,
          scheduledFor: payload.scheduledFor,
        });
        const existing = cloudPosts.find((p) => p.id === postId)!;
        return { ...existing, ...payload, updatedAtIso: nowIso };
      }
      const createdId = await createCloudPost(uid, payload);
      return {
        ...payload,
        id: createdId,
        ownerId: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
    }

    if (postId && demoPosts.some((p) => p.id === postId)) {
      const updated: SocialPost = {
        ...demoPosts.find((p) => p.id === postId)!,
        ...payload,
        updatedAtIso: nowIso,
      };
      setDemoPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      return updated;
    }

    const created: SocialPost = {
      ...payload,
      id: `post_demo_${Date.now()}`,
      ownerId: 'demo-workspace',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    setDemoPosts((prev) => [created, ...prev]);
    return created;
  };

  const handlePublishStatusChange = async (
    postId: string,
    status: SocialPost['status'],
    scheduledFor: string,
    receiptId: string,
  ): Promise<void> => {
    if (isCloudMode && uid) {
      await updateCloudPostStatus(postId, status, scheduledFor, receiptId);
      return;
    }
    setDemoPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              status,
              scheduledFor,
              publishReceiptId: receiptId,
              updatedAtIso: new Date().toISOString(),
            }
          : p,
      ),
    );
  };

  const handleDeletePost = async (postId: string): Promise<void> => {
    if (isCloudMode && uid) {
      await deleteCloudPost(postId);
    } else {
      setDemoPosts((prev) => prev.filter((p) => p.id !== postId));
    }
    if (activePostId === postId) {
      setActivePostId(null);
    }
  };

  // Campaign & Project Folder CRUD handlers
  const handleCreateCampaign = async (
    payload: Omit<AdCampaign, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ): Promise<void> => {
    if (isCloudMode && uid) {
      await createCloudCampaign(uid, payload);
      return;
    }
    const nowIso = new Date().toISOString();
    const id = `camp_demo_${Date.now()}`;
    const created: AdCampaign = {
      ...payload,
      id,
      ownerId: 'demo-workspace',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    setDemoCampaigns((prev) => [created, ...prev]);
    setDemoFolders((prev) => [
      {
        id,
        ownerId: 'demo-workspace',
        campaignId: id,
        brief: `Campaign brief for ${created.name}.`,
        visualDirection: 'Editorial framing aligned with channel safe zones.',
        brandNotes: 'Standard disclosure and conversion offer guidelines.',
        assignedCharacterIds: [],
        deliverables: [
          { id: `del_${Date.now()}_1`, label: 'Hero Visual Keyframe', done: false, ownerRole: 'Creative' },
          { id: `del_${Date.now()}_2`, label: 'Primary Video Cutdown', done: false, ownerRole: 'Motion' },
        ],
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
      ...prev,
    ]);
  };

  const handleUpdateCampaignStatus = async (
    campaignId: string,
    status: CampaignStatus,
  ): Promise<void> => {
    if (isCloudMode && uid) {
      await updateCloudCampaignStatus(campaignId, status);
      return;
    }
    setDemoCampaigns((prev) =>
      prev.map((c) =>
        c.id === campaignId ? { ...c, status, updatedAtIso: new Date().toISOString() } : c,
      ),
    );
  };

  const handleUpdateCampaignBudget = async (
    campaign: AdCampaign,
    newDailyBudget: number,
  ): Promise<void> => {
    if (isCloudMode && uid) {
      await updateCloudCampaignConfig(campaign.id, {
        name: campaign.name,
        objective: campaign.objective,
        channels: campaign.channels,
        dailyBudget: newDailyBudget,
        targetAudience: campaign.targetAudience,
        linkedPostId: campaign.linkedPostId,
      });
      return;
    }
    setDemoCampaigns((prev) =>
      prev.map((c) =>
        c.id === campaign.id
          ? { ...c, dailyBudget: newDailyBudget, updatedAtIso: new Date().toISOString() }
          : c,
      ),
    );
  };

  const handleDeleteCampaign = async (campaignId: string): Promise<void> => {
    if (isCloudMode && uid) {
      await deleteCloudCampaign(campaignId);
    } else {
      setDemoCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
      setDemoFolders((prev) => prev.filter((f) => f.campaignId !== campaignId));
      setDemoAssets((prev) => prev.filter((a) => a.campaignId !== campaignId));
    }
    if (selectedFolderCampaignId === campaignId) {
      setSelectedFolderCampaignId(null);
    }
  };

  const getFallbackFolder = (campaignId: string): CampaignFolder => {
    const existing = folders.find((f) => f.campaignId === campaignId);
    if (existing) return existing;
    const now = new Date().toISOString();
    return {
      id: campaignId,
      ownerId: uid || 'demo-workspace',
      campaignId,
      brief: '',
      visualDirection: '',
      brandNotes: '',
      assignedCharacterIds: [],
      deliverables: [],
      createdAtIso: now,
      updatedAtIso: now,
    };
  };

  const handleSaveFolderBrief = async (
    campaignId: string,
    brief: string,
    visualDirection: string,
    brandNotes: string,
  ): Promise<void> => {
    const fallback = getFallbackFolder(campaignId);
    if (isCloudMode && uid) {
      const existsInCloud = cloudFolders.some((f) => f.campaignId === campaignId);
      await upsertCloudCampaignFolder(
        uid,
        campaignId,
        existsInCloud,
        { type: 'brief', brief, visualDirection, brandNotes },
        fallback,
      );
      return;
    }
    const now = new Date().toISOString();
    setDemoFolders((prev) => {
      const found = prev.some((f) => f.campaignId === campaignId);
      if (found) {
        return prev.map((f) =>
          f.campaignId === campaignId
            ? { ...f, brief, visualDirection, brandNotes, updatedAtIso: now }
            : f,
        );
      }
      return [{ ...fallback, brief, visualDirection, brandNotes, updatedAtIso: now }, ...prev];
    });
  };

  const handleUpdateFolderCharacters = async (
    campaignId: string,
    assignedCharacterIds: string[],
  ): Promise<void> => {
    const fallback = getFallbackFolder(campaignId);
    if (isCloudMode && uid) {
      const existsInCloud = cloudFolders.some((f) => f.campaignId === campaignId);
      await upsertCloudCampaignFolder(
        uid,
        campaignId,
        existsInCloud,
        { type: 'characters', assignedCharacterIds },
        fallback,
      );
      return;
    }
    const now = new Date().toISOString();
    setDemoFolders((prev) => {
      const found = prev.some((f) => f.campaignId === campaignId);
      if (found) {
        return prev.map((f) =>
          f.campaignId === campaignId ? { ...f, assignedCharacterIds, updatedAtIso: now } : f,
        );
      }
      return [{ ...fallback, assignedCharacterIds, updatedAtIso: now }, ...prev];
    });
  };

  const handleUpdateFolderDeliverables = async (
    campaignId: string,
    deliverables: CampaignDeliverable[],
  ): Promise<void> => {
    const fallback = getFallbackFolder(campaignId);
    if (isCloudMode && uid) {
      const existsInCloud = cloudFolders.some((f) => f.campaignId === campaignId);
      await upsertCloudCampaignFolder(
        uid,
        campaignId,
        existsInCloud,
        { type: 'deliverables', deliverables },
        fallback,
      );
      return;
    }
    const now = new Date().toISOString();
    setDemoFolders((prev) => {
      const found = prev.some((f) => f.campaignId === campaignId);
      if (found) {
        return prev.map((f) =>
          f.campaignId === campaignId ? { ...f, deliverables, updatedAtIso: now } : f,
        );
      }
      return [{ ...fallback, deliverables, updatedAtIso: now }, ...prev];
    });
  };

  const handleAddCampaignAsset = async (
    asset: Omit<CampaignAsset, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ): Promise<void> => {
    if (isCloudMode && uid) {
      await createCloudCampaignAsset(uid, asset);
      return;
    }
    const now = new Date().toISOString();
    const created: CampaignAsset = {
      ...asset,
      id: `casset_demo_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      ownerId: 'demo-workspace',
      createdAtIso: now,
      updatedAtIso: now,
    };
    setDemoAssets((prev) => [created, ...prev]);
  };

  const handleDeleteCampaignAsset = async (assetId: string): Promise<void> => {
    if (isCloudMode && uid) {
      await deleteCloudCampaignAsset(assetId);
      return;
    }
    setDemoAssets((prev) => prev.filter((a) => a.id !== assetId));
  };

  // Character Bible CRUD handlers
  const handleCreateCharacter = async (
    payload: Omit<CharacterBible, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ): Promise<CharacterBible> => {
    const now = new Date().toISOString();
    if (isCloudMode && uid) {
      const id = await createCloudCharacter(uid, payload);
      return { ...payload, id, ownerId: uid, createdAtIso: now, updatedAtIso: now };
    }
    const created: CharacterBible = {
      ...payload,
      id: `char_demo_${Date.now()}`,
      ownerId: 'demo-workspace',
      createdAtIso: now,
      updatedAtIso: now,
    };
    setDemoCharacters((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateCharacter = async (character: CharacterBible): Promise<void> => {
    if (isCloudMode && uid) {
      await updateCloudCharacterProfile(character.id, {
        name: character.name,
        role: character.role,
        archetype: character.archetype,
        ageRange: character.ageRange,
        masterSeed: character.masterSeed,
        modelProfile: character.modelProfile,
        consistencyPrompt: character.consistencyPrompt,
        negativePrompt: character.negativePrompt,
        bio: character.bio,
        voiceTone: character.voiceTone,
        appearance: character.appearance,
        wardrobe: character.wardrobe,
        lightingStyle: character.lightingStyle,
        catchphrases: character.catchphrases,
        paletteHexes: character.paletteHexes,
        primaryImageUrl: character.primaryImageUrl,
      });
      await updateCloudCharacterReferences(character.id, {
        primaryImageUrl: character.primaryImageUrl,
        referenceSheets: character.referenceSheets,
        seedPresets: character.seedPresets,
        masterSeed: character.masterSeed,
      });
      await updateCloudCharacterLinks(character.id, character.campaignIds, character.status);
      return;
    }
    setDemoCharacters((prev) =>
      prev.map((c) =>
        c.id === character.id ? { ...character, updatedAtIso: new Date().toISOString() } : c,
      ),
    );
  };

  const handleDeleteCharacter = async (characterId: string): Promise<void> => {
    if (isCloudMode && uid) {
      await deleteCloudCharacter(characterId);
    } else {
      setDemoCharacters((prev) => prev.filter((c) => c.id !== characterId));
    }
    if (selectedCharacterId === characterId) {
      setSelectedCharacterId(null);
    }
  };

  const showCloudStarterBanner =
    isCloudMode && cloudLoaded && cloudPosts.length === 0 && cloudCampaigns.length === 0;

  const omnirouteLive = integrationsStatus?.externalProviders?.find(
    (p) => p.id === 'omniroute',
  )?.configured;

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 flex">
      {/* Left Navigation Sidebar */}
      <aside className="w-[248px] shrink-0 bg-white border-r border-slate-200 hidden lg:flex flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-slate-200">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Meridian Ad Studio
            </span>
          </div>

          <nav className="p-4 space-y-1" aria-label="Workspace navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mx-4 mt-4 pt-4 border-t border-slate-100">
            <p className="px-3 text-[11px] font-medium text-slate-400">AI & Channel Gateways</p>
            <div className="mt-2 px-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>OmniRoute</span>
                <span className={omnirouteLive ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                  {omnirouteLive ? 'Ready' : 'Env Secret'}
                </span>
              </div>
              {(['instagram', 'tiktok', 'facebook', 'youtube'] as const).map((ch) => {
                const live = integrationsStatus?.channels[ch]?.connected;
                return (
                  <div key={ch} className="flex items-center justify-between text-slate-600">
                    <span className="capitalize">{ch}</span>
                    <span className={live ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                      {live ? 'Live' : 'Sandbox'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Workspace Persistence Control */}
        <div className="p-4 border-t border-slate-200">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-blue-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {user.displayName || 'Workspace Owner'}
                  </p>
                  <p className="text-[11px] text-emerald-700 truncate flex items-center gap-1">
                    <Cloud className="w-3 h-3 shrink-0" />
                    Firestore Synced
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Running in interactive demo mode. Sign in to save folders, character bibles, and campaigns to Firestore.
              </p>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean SaaS Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 lg:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-display font-bold text-slate-900 lg:hidden whitespace-nowrap">
              Meridian
            </span>
            <span className="text-slate-400 hidden sm:inline">Workspace</span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <h1 className="font-semibold text-slate-900 truncate">{TAB_TITLES[activeTab]}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!user && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authBusy}
                className="lg:hidden px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActivePostId(null);
                setActiveTab('postmaker');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Post
            </button>
          </div>
        </header>

        {/* Mobile / Tablet Navigation Bar */}
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Viewport Container */}
        <main className="flex-1 p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {cloudError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700"
            >
              {cloudError}
            </div>
          )}

          {showCloudStarterBanner && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Database className="w-5 h-5 text-blue-700 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Your cloud workspace is ready
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Import the starter posts, 4 campaign project folders with assets, and 4 Character Bibles with reference seeds into Firestore.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLoadStarterCloudData}
                disabled={seedingCloud}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                {seedingCloud ? 'Importing...' : 'Load Starter Demo Data'}
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              posts={posts}
              campaigns={campaigns}
              onNavigate={setActiveTab}
              onSelectPost={(p) => setActivePostId(p.id)}
            />
          )}

          {activeTab === 'postmaker' && (
            <PostmakerView
              posts={posts}
              activePostId={activePostId}
              aiRouting={aiRouting}
              prefillHook={prefillHook}
              onClearPrefillHook={() => setPrefillHook(null)}
              injectedMedia={injectedMedia}
              onClearInjectedMedia={() => setInjectedMedia(null)}
              injectedCopy={injectedCopy}
              onClearInjectedCopy={() => setInjectedCopy(null)}
              onOpenMediaStudio={(currentImageUrl, currentAspect) => {
                setMediaStudioSeed({
                  imageUrl: currentImageUrl,
                  aspectRatio: currentAspect,
                  mode: 'image',
                  videoClipUrl: null,
                });
                setActiveTab('media');
              }}
              onSelectPostId={setActivePostId}
              onSavePost={handleSavePost}
              onDeletePost={handleDeletePost}
              onPublishStatusChange={handlePublishStatusChange}
            />
          )}

          {activeTab === 'media' && (
            <MediaStudioView
              initialImageUrl={mediaStudioSeed.imageUrl}
              initialAspectRatio={mediaStudioSeed.aspectRatio}
              initialStudioMode={mediaStudioSeed.mode}
              initialVideoClipUrl={mediaStudioSeed.videoClipUrl}
              initialPromptHint={mediaStudioSeed.promptHint}
              campaigns={campaigns}
              characters={characters}
              importedMedia={importedMedia}
              onRegisterImportedMedia={handleRegisterImportedMedia}
              onSaveAssetToCampaign={handleAddCampaignAsset}
              onApplyImageToPost={(dataUrl, aspectRatio) => {
                setInjectedMedia({ url: dataUrl, mediaType: 'image', aspectRatio });
                setActiveTab('postmaker');
              }}
              onApplyVideoToPost={(videoUrl, aspectRatio) => {
                setInjectedMedia({ url: videoUrl, mediaType: 'video', aspectRatio });
                setActiveTab('postmaker');
              }}
              onApplyCopyToPost={(copy) => {
                setInjectedCopy(copy);
                setActiveTab('postmaker');
              }}
            />
          )}

          {activeTab === 'campaigns' && (
            <CampaignsView
              campaigns={campaigns}
              folders={folders}
              assets={assets}
              posts={posts}
              characters={characters}
              importedMedia={importedMedia}
              selectedFolderCampaignId={selectedFolderCampaignId}
              onSelectFolderCampaignId={setSelectedFolderCampaignId}
              onCreateCampaign={handleCreateCampaign}
              onUpdateCampaignStatus={handleUpdateCampaignStatus}
              onUpdateCampaignBudget={handleUpdateCampaignBudget}
              onDeleteCampaign={handleDeleteCampaign}
              onSaveFolderBrief={handleSaveFolderBrief}
              onUpdateFolderCharacters={handleUpdateFolderCharacters}
              onUpdateFolderDeliverables={handleUpdateFolderDeliverables}
              onAddCampaignAsset={handleAddCampaignAsset}
              onDeleteCampaignAsset={handleDeleteCampaignAsset}
              onRegisterImportedMedia={handleRegisterImportedMedia}
              onOpenAssetInImageStudio={(url, aspect) => {
                setMediaStudioSeed({
                  imageUrl: url,
                  aspectRatio: aspect,
                  mode: 'image',
                  videoClipUrl: null,
                });
                setActiveTab('media');
              }}
              onOpenAssetInVideoStudio={(url, isVideo, aspect) => {
                setMediaStudioSeed({
                  imageUrl: isVideo ? STUDIO_CREATIVE_LIBRARY[0].url : url,
                  aspectRatio: aspect,
                  mode: 'video',
                  videoClipUrl: isVideo ? url : null,
                });
                setActiveTab('media');
              }}
              onSendAssetToPostmaker={(url, mediaType, aspectRatio) => {
                setInjectedMedia({ url, mediaType, aspectRatio });
                setActiveTab('postmaker');
              }}
              onOpenPostInPostmaker={(postId) => {
                setActivePostId(postId);
                setActiveTab('postmaker');
              }}
              onOpenCharacterBible={(characterId) => {
                setSelectedCharacterId(characterId);
                setActiveTab('characters');
              }}
              onDraftHookInPostmaker={(hookText) => {
                setPrefillHook(hookText);
                setActiveTab('postmaker');
              }}
            />
          )}

          {activeTab === 'characters' && (
            <CharacterBibleView
              characters={characters}
              campaigns={campaigns}
              selectedCharacterId={selectedCharacterId}
              aiRouting={aiRouting}
              onSelectCharacterId={setSelectedCharacterId}
              onCreateCharacter={handleCreateCharacter}
              onUpdateCharacter={handleUpdateCharacter}
              onDeleteCharacter={handleDeleteCharacter}
              onOpenImageInStudio={(url, aspect) => {
                setMediaStudioSeed({
                  imageUrl: url,
                  aspectRatio: aspect,
                  mode: 'image',
                  videoClipUrl: null,
                });
                setActiveTab('media');
              }}
              onOpenVideoInStudio={(url, promptHint) => {
                setMediaStudioSeed({
                  imageUrl: url,
                  aspectRatio: '9:16',
                  mode: 'video',
                  videoClipUrl: null,
                  promptHint,
                });
                setActiveTab('media');
              }}
              onOpenCampaignFolder={(campaignId) => {
                setSelectedFolderCampaignId(campaignId);
                setActiveTab('campaigns');
              }}
            />
          )}

          {activeTab === 'integrations' && (
            <IntegrationsView
              status={integrationsStatus}
              loading={loadingIntegrations}
              aiRouting={aiRouting}
              onChangeAiRouting={setAiRouting}
              onRefresh={refreshIntegrations}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MeridianWorkspace />
    </ErrorBoundary>
  );
}

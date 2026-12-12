import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  type AdCampaign,
  type CampaignAsset,
  type CampaignDeliverable,
  type CampaignFolder,
  type CharacterBible,
  type CharacterReferenceSheet,
  type CharacterSeedPreset,
  type SocialChannel,
  type SocialPost,
} from '../types/studio';
import {
  INITIAL_DEMO_ASSETS,
  INITIAL_DEMO_CAMPAIGNS,
  INITIAL_DEMO_CHARACTERS,
  INITIAL_DEMO_FOLDERS,
  INITIAL_DEMO_POSTS,
  STUDIO_CREATIVE_LIBRARY,
} from '../data/demoWorkspace';

const VALID_CHANNELS: SocialChannel[] = ['instagram', 'tiktok', 'facebook', 'youtube'];

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  return cleaned || `item_${Date.now()}`;
}

function sanitizeChannels(channels: SocialChannel[]): SocialChannel[] {
  const filtered = channels.filter((c) => VALID_CHANNELS.includes(c));
  return filtered.length > 0 ? Array.from(new Set(filtered)).slice(0, 4) : ['instagram'];
}

function sanitizeHashtags(tags: string[]): string[] {
  return tags
    .map((t) => t.replace(/^#/, '').trim().slice(0, BLUEPRINT_LIMITS.hashtagMaxLen))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.hashtagsMaxCount);
}

function sanitizeMediaUrlForFirestore(rawUrl: string, fallback = STUDIO_CREATIVE_LIBRARY[0].url): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.length > BLUEPRINT_LIMITS.mediaUrlMax) {
    return fallback;
  }
  return trimmed;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

export function subscribeUserPosts(
  uid: string,
  onData: (posts: SocialPost[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'posts';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SocialPost[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId || uid),
          title: String(d.title || ''),
          hook: String(d.hook || ''),
          caption: String(d.caption || ''),
          callToAction: String(d.callToAction || ''),
          hashtags: Array.isArray(d.hashtags) ? d.hashtags.map(String) : [],
          channels: Array.isArray(d.channels) ? (d.channels as SocialChannel[]) : ['instagram'],
          mediaUrl: String(d.mediaUrl || ''),
          aspectRatio: d.aspectRatio || '4:5',
          status: d.status || 'draft',
          scheduledFor: String(d.scheduledFor || ''),
          publishReceiptId: String(d.publishReceiptId || ''),
          createdAtIso: timestampToIso(d.createdAt),
          updatedAtIso: timestampToIso(d.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeUserCampaigns(
  uid: string,
  onData: (campaigns: AdCampaign[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'campaigns';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdCampaign[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId || uid),
          name: String(d.name || ''),
          objective: d.objective || 'conversions',
          channels: Array.isArray(d.channels) ? (d.channels as SocialChannel[]) : ['instagram'],
          status: d.status || 'draft',
          dailyBudget: Number(d.dailyBudget) || 50,
          totalSpend: Number(d.totalSpend) || 0,
          impressions: Math.trunc(Number(d.impressions) || 0),
          clicks: Math.trunc(Number(d.clicks) || 0),
          conversions: Math.trunc(Number(d.conversions) || 0),
          roas: Number(d.roas) || 0,
          targetAudience: String(d.targetAudience || ''),
          linkedPostId: String(d.linkedPostId || ''),
          createdAtIso: timestampToIso(d.createdAt),
          updatedAtIso: timestampToIso(d.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeUserCampaignFolders(
  uid: string,
  onData: (folders: CampaignFolder[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'campaignFolders';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CampaignFolder[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId || uid),
          campaignId: String(d.campaignId || snap.id),
          brief: String(d.brief || ''),
          visualDirection: String(d.visualDirection || ''),
          brandNotes: String(d.brandNotes || ''),
          assignedCharacterIds: Array.isArray(d.assignedCharacterIds)
            ? d.assignedCharacterIds.map(String)
            : [],
          deliverables: Array.isArray(d.deliverables)
            ? (d.deliverables as CampaignDeliverable[])
            : [],
          createdAtIso: timestampToIso(d.createdAt),
          updatedAtIso: timestampToIso(d.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeUserCampaignAssets(
  uid: string,
  onData: (assets: CampaignAsset[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'campaignAssets';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CampaignAsset[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId || uid),
          campaignId: String(d.campaignId || ''),
          name: String(d.name || 'Untitled Asset'),
          assetType: d.assetType || 'image',
          source: d.source || 'studio',
          mediaUrl: String(d.mediaUrl || ''),
          aspectRatio: d.aspectRatio || '4:5',
          dimensions: String(d.dimensions || '1080x1350'),
          durationSec: Number(d.durationSec) || 0,
          notes: String(d.notes || ''),
          tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
          createdAtIso: timestampToIso(d.createdAt),
          updatedAtIso: timestampToIso(d.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeUserCharacters(
  uid: string,
  onData: (characters: CharacterBible[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'characters';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CharacterBible[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId || uid),
          name: String(d.name || 'Unnamed Character'),
          role: String(d.role || ''),
          archetype: String(d.archetype || ''),
          ageRange: String(d.ageRange || ''),
          status: d.status || 'active',
          masterSeed: Math.trunc(Number(d.masterSeed) || 48291044),
          modelProfile: String(d.modelProfile || 'omniroute/flux-editorial-v2'),
          consistencyPrompt: String(d.consistencyPrompt || ''),
          negativePrompt: String(d.negativePrompt || ''),
          bio: String(d.bio || ''),
          voiceTone: String(d.voiceTone || ''),
          appearance: String(d.appearance || ''),
          wardrobe: String(d.wardrobe || ''),
          lightingStyle: String(d.lightingStyle || ''),
          catchphrases: Array.isArray(d.catchphrases) ? d.catchphrases.map(String) : [],
          paletteHexes: Array.isArray(d.paletteHexes) ? d.paletteHexes.map(String) : [],
          campaignIds: Array.isArray(d.campaignIds) ? d.campaignIds.map(String) : [],
          primaryImageUrl: String(d.primaryImageUrl || STUDIO_CREATIVE_LIBRARY[0].url),
          referenceSheets: Array.isArray(d.referenceSheets)
            ? (d.referenceSheets as CharacterReferenceSheet[])
            : [],
          seedPresets: Array.isArray(d.seedPresets)
            ? (d.seedPresets as CharacterSeedPreset[])
            : [],
          createdAtIso: timestampToIso(d.createdAt),
          updatedAtIso: timestampToIso(d.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createCloudPost(
  uid: string,
  post: Omit<SocialPost, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
): Promise<string> {
  const id = sanitizeId(`post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `posts/${id}`;
  try {
    await setDoc(doc(db, 'posts', id), {
      ownerId: uid,
      title: post.title.trim().slice(0, BLUEPRINT_LIMITS.titleMax) || 'Untitled Post',
      hook: post.hook.trim().slice(0, BLUEPRINT_LIMITS.hookMax),
      caption: post.caption.trim().slice(0, BLUEPRINT_LIMITS.captionMax) || 'Draft post copy',
      callToAction: post.callToAction.trim().slice(0, BLUEPRINT_LIMITS.ctaMax),
      hashtags: sanitizeHashtags(post.hashtags),
      channels: sanitizeChannels(post.channels),
      mediaUrl: sanitizeMediaUrlForFirestore(post.mediaUrl),
      aspectRatio: post.aspectRatio,
      status: post.status,
      scheduledFor: post.scheduledFor.trim().slice(0, 64),
      publishReceiptId: post.publishReceiptId.trim().slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudPostContent(
  postId: string,
  fields: Pick<
    SocialPost,
    'title' | 'hook' | 'caption' | 'callToAction' | 'hashtags' | 'channels' | 'mediaUrl' | 'aspectRatio' | 'scheduledFor'
  >,
): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      title: fields.title.trim().slice(0, BLUEPRINT_LIMITS.titleMax) || 'Untitled Post',
      hook: fields.hook.trim().slice(0, BLUEPRINT_LIMITS.hookMax),
      caption: fields.caption.trim().slice(0, BLUEPRINT_LIMITS.captionMax) || 'Draft post copy',
      callToAction: fields.callToAction.trim().slice(0, BLUEPRINT_LIMITS.ctaMax),
      hashtags: sanitizeHashtags(fields.hashtags),
      channels: sanitizeChannels(fields.channels),
      mediaUrl: sanitizeMediaUrlForFirestore(fields.mediaUrl),
      aspectRatio: fields.aspectRatio,
      scheduledFor: fields.scheduledFor.trim().slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudPostStatus(
  postId: string,
  status: SocialPost['status'],
  scheduledFor: string,
  publishReceiptId: string,
): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      status,
      scheduledFor: scheduledFor.trim().slice(0, 64),
      publishReceiptId: publishReceiptId.trim().slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPost(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudCampaign(
  uid: string,
  campaign: Omit<AdCampaign, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
): Promise<string> {
  const id = sanitizeId(`camp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `campaigns/${id}`;
  const budget = Math.min(
    BLUEPRINT_LIMITS.budgetMax,
    Math.max(BLUEPRINT_LIMITS.budgetMin, Number(campaign.dailyBudget) || 50),
  );
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'campaigns', id), {
      ownerId: uid,
      name: campaign.name.trim().slice(0, BLUEPRINT_LIMITS.titleMax) || 'Untitled Campaign',
      objective: campaign.objective,
      channels: sanitizeChannels(campaign.channels),
      status: campaign.status,
      dailyBudget: budget,
      totalSpend: Math.max(0, Number(campaign.totalSpend) || 0),
      impressions: Math.max(0, Math.trunc(Number(campaign.impressions) || 0)),
      clicks: Math.max(0, Math.trunc(Number(campaign.clicks) || 0)),
      conversions: Math.max(0, Math.trunc(Number(campaign.conversions) || 0)),
      roas: Math.max(0, Number(campaign.roas) || 0),
      targetAudience: campaign.targetAudience.trim().slice(0, BLUEPRINT_LIMITS.audienceMax),
      linkedPostId: campaign.linkedPostId.trim().slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Atomically create the paired Project Folder
    batch.set(doc(db, 'campaignFolders', id), {
      ownerId: uid,
      campaignId: id,
      brief: `Campaign brief for ${campaign.name.trim().slice(0, 120)}. Define core hook, visual pacing, and conversion offer here.`,
      visualDirection: 'Clean editorial composition matched to target channel aspect ratios.',
      brandNotes: 'Follow channel safe zones and mandatory offer disclosures.',
      assignedCharacterIds: [],
      deliverables: [
        { id: `del_${Date.now()}_1`, label: 'Hero Visual Keyframe', done: false, ownerRole: 'Creative' },
        { id: `del_${Date.now()}_2`, label: 'Primary Video Cutdown', done: false, ownerRole: 'Motion' },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudCampaignStatus(
  campaignId: string,
  status: AdCampaign['status'],
): Promise<void> {
  const path = `campaigns/${campaignId}`;
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCampaignConfig(
  campaignId: string,
  fields: Pick<
    AdCampaign,
    'name' | 'objective' | 'channels' | 'dailyBudget' | 'targetAudience' | 'linkedPostId'
  >,
): Promise<void> {
  const path = `campaigns/${campaignId}`;
  const budget = Math.min(
    BLUEPRINT_LIMITS.budgetMax,
    Math.max(BLUEPRINT_LIMITS.budgetMin, Number(fields.dailyBudget) || 50),
  );
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      name: fields.name.trim().slice(0, BLUEPRINT_LIMITS.titleMax) || 'Untitled Campaign',
      objective: fields.objective,
      channels: sanitizeChannels(fields.channels),
      dailyBudget: budget,
      targetAudience: fields.targetAudience.trim().slice(0, BLUEPRINT_LIMITS.audienceMax),
      linkedPostId: fields.linkedPostId.trim().slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudCampaign(campaignId: string): Promise<void> {
  const path = `campaigns/${campaignId}`;
  try {
    await deleteDoc(doc(db, 'campaigns', campaignId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Campaign Folder & Asset CRUD
export async function upsertCloudCampaignFolder(
  uid: string,
  campaignId: string,
  existsInCloud: boolean,
  action:
    | { type: 'brief'; brief: string; visualDirection: string; brandNotes: string }
    | { type: 'characters'; assignedCharacterIds: string[] }
    | { type: 'deliverables'; deliverables: CampaignDeliverable[] },
  fallbackFolder: CampaignFolder,
): Promise<void> {
  const path = `campaignFolders/${campaignId}`;
  try {
    if (!existsInCloud) {
      await setDoc(doc(db, 'campaignFolders', campaignId), {
        ownerId: uid,
        campaignId,
        brief: (action.type === 'brief' ? action.brief : fallbackFolder.brief).slice(0, BLUEPRINT_LIMITS.briefMax),
        visualDirection: (action.type === 'brief' ? action.visualDirection : fallbackFolder.visualDirection).slice(0, BLUEPRINT_LIMITS.directionMax),
        brandNotes: (action.type === 'brief' ? action.brandNotes : fallbackFolder.brandNotes).slice(0, BLUEPRINT_LIMITS.directionMax),
        assignedCharacterIds: (action.type === 'characters' ? action.assignedCharacterIds : fallbackFolder.assignedCharacterIds).slice(0, 20),
        deliverables: (action.type === 'deliverables' ? action.deliverables : fallbackFolder.deliverables).slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (action.type === 'brief') {
      await updateDoc(doc(db, 'campaignFolders', campaignId), {
        brief: action.brief.slice(0, BLUEPRINT_LIMITS.briefMax),
        visualDirection: action.visualDirection.slice(0, BLUEPRINT_LIMITS.directionMax),
        brandNotes: action.brandNotes.slice(0, BLUEPRINT_LIMITS.directionMax),
        updatedAt: serverTimestamp(),
      });
    } else if (action.type === 'characters') {
      await updateDoc(doc(db, 'campaignFolders', campaignId), {
        assignedCharacterIds: action.assignedCharacterIds.slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'campaignFolders', campaignId), {
        deliverables: action.deliverables.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCloudCampaignAsset(
  uid: string,
  asset: Omit<CampaignAsset, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
): Promise<string> {
  const id = sanitizeId(`casset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `campaignAssets/${id}`;
  try {
    await setDoc(doc(db, 'campaignAssets', id), {
      ownerId: uid,
      campaignId: asset.campaignId,
      name: asset.name.trim().slice(0, BLUEPRINT_LIMITS.titleMax) || 'Campaign Asset',
      assetType: asset.assetType,
      source: asset.source,
      mediaUrl: sanitizeMediaUrlForFirestore(asset.mediaUrl),
      aspectRatio: asset.aspectRatio,
      dimensions: asset.dimensions.trim().slice(0, 40) || '1080x1350',
      durationSec: Math.max(0, Math.min(7200, Number(asset.durationSec) || 0)),
      notes: asset.notes.trim().slice(0, BLUEPRINT_LIMITS.assetNotesMax),
      tags: asset.tags.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudCampaignAsset(assetId: string): Promise<void> {
  const path = `campaignAssets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'campaignAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Character Bible CRUD
function sanitizeReferenceSheets(sheets: CharacterReferenceSheet[]): CharacterReferenceSheet[] {
  return sheets.slice(0, 12).map((s) => ({
    id: sanitizeId(s.id || `ref_${Date.now()}`),
    label: String(s.label || 'Reference Frame').slice(0, 80),
    angle: String(s.angle || 'Front').slice(0, 60),
    imageUrl: sanitizeMediaUrlForFirestore(s.imageUrl),
    seed: Math.max(0, Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(s.seed) || 0))),
    notes: String(s.notes || '').slice(0, 240),
  }));
}

function sanitizeSeedPresets(presets: CharacterSeedPreset[]): CharacterSeedPreset[] {
  return presets.slice(0, 12).map((p) => ({
    label: String(p.label || 'Preset').slice(0, 80),
    seed: Math.max(0, Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(p.seed) || 0))),
    expression: String(p.expression || '').slice(0, 120),
    notes: String(p.notes || '').slice(0, 240),
  }));
}

export async function createCloudCharacter(
  uid: string,
  character: Omit<CharacterBible, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
): Promise<string> {
  const id = sanitizeId(`char_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `characters/${id}`;
  try {
    await setDoc(doc(db, 'characters', id), {
      ownerId: uid,
      name: character.name.trim().slice(0, BLUEPRINT_LIMITS.characterNameMax) || 'Untitled Character',
      role: character.role.trim().slice(0, 120),
      archetype: character.archetype.trim().slice(0, 80),
      ageRange: character.ageRange.trim().slice(0, 40),
      status: character.status,
      masterSeed: Math.max(
        0,
        Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(character.masterSeed) || 48291044)),
      ),
      modelProfile: character.modelProfile.trim().slice(0, 80) || 'omniroute/flux-editorial-v2',
      consistencyPrompt: character.consistencyPrompt.trim().slice(0, BLUEPRINT_LIMITS.consistencyPromptMax),
      negativePrompt: character.negativePrompt.trim().slice(0, BLUEPRINT_LIMITS.negativePromptMax),
      bio: character.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax),
      voiceTone: character.voiceTone.trim().slice(0, 300),
      appearance: character.appearance.trim().slice(0, 1000),
      wardrobe: character.wardrobe.trim().slice(0, 800),
      lightingStyle: character.lightingStyle.trim().slice(0, 400),
      catchphrases: character.catchphrases.map((c) => c.trim().slice(0, 140)).filter(Boolean).slice(0, 10),
      paletteHexes: character.paletteHexes.map((h) => h.trim().slice(0, 16)).filter(Boolean).slice(0, 8),
      campaignIds: character.campaignIds.slice(0, 20),
      primaryImageUrl: sanitizeMediaUrlForFirestore(character.primaryImageUrl),
      referenceSheets: sanitizeReferenceSheets(character.referenceSheets),
      seedPresets: sanitizeSeedPresets(character.seedPresets),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudCharacterProfile(
  characterId: string,
  fields: Pick<
    CharacterBible,
    | 'name'
    | 'role'
    | 'archetype'
    | 'ageRange'
    | 'masterSeed'
    | 'modelProfile'
    | 'consistencyPrompt'
    | 'negativePrompt'
    | 'bio'
    | 'voiceTone'
    | 'appearance'
    | 'wardrobe'
    | 'lightingStyle'
    | 'catchphrases'
    | 'paletteHexes'
    | 'primaryImageUrl'
  >,
): Promise<void> {
  const path = `characters/${characterId}`;
  try {
    await updateDoc(doc(db, 'characters', characterId), {
      name: fields.name.trim().slice(0, BLUEPRINT_LIMITS.characterNameMax) || 'Untitled Character',
      role: fields.role.trim().slice(0, 120),
      archetype: fields.archetype.trim().slice(0, 80),
      ageRange: fields.ageRange.trim().slice(0, 40),
      masterSeed: Math.max(
        0,
        Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(fields.masterSeed) || 48291044)),
      ),
      modelProfile: fields.modelProfile.trim().slice(0, 80) || 'omniroute/flux-editorial-v2',
      consistencyPrompt: fields.consistencyPrompt.trim().slice(0, BLUEPRINT_LIMITS.consistencyPromptMax),
      negativePrompt: fields.negativePrompt.trim().slice(0, BLUEPRINT_LIMITS.negativePromptMax),
      bio: fields.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax),
      voiceTone: fields.voiceTone.trim().slice(0, 300),
      appearance: fields.appearance.trim().slice(0, 1000),
      wardrobe: fields.wardrobe.trim().slice(0, 800),
      lightingStyle: fields.lightingStyle.trim().slice(0, 400),
      catchphrases: fields.catchphrases.map((c) => c.trim().slice(0, 140)).filter(Boolean).slice(0, 10),
      paletteHexes: fields.paletteHexes.map((h) => h.trim().slice(0, 16)).filter(Boolean).slice(0, 8),
      primaryImageUrl: sanitizeMediaUrlForFirestore(fields.primaryImageUrl),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCharacterReferences(
  characterId: string,
  fields: Pick<CharacterBible, 'primaryImageUrl' | 'referenceSheets' | 'seedPresets' | 'masterSeed'>,
): Promise<void> {
  const path = `characters/${characterId}`;
  try {
    await updateDoc(doc(db, 'characters', characterId), {
      primaryImageUrl: sanitizeMediaUrlForFirestore(fields.primaryImageUrl),
      referenceSheets: sanitizeReferenceSheets(fields.referenceSheets),
      seedPresets: sanitizeSeedPresets(fields.seedPresets),
      masterSeed: Math.max(
        0,
        Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(fields.masterSeed) || 48291044)),
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCharacterLinks(
  characterId: string,
  campaignIds: string[],
  status: CharacterBible['status'],
): Promise<void> {
  const path = `characters/${characterId}`;
  try {
    await updateDoc(doc(db, 'characters', characterId), {
      campaignIds: campaignIds.slice(0, 20),
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudCharacter(characterId: string): Promise<void> {
  const path = `characters/${characterId}`;
  try {
    await deleteDoc(doc(db, 'characters', characterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterWorkspace(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const suffix = uid.slice(0, 6);
  const campIdMap = new Map<string, string>();
  const charIdMap = new Map<string, string>();

  for (const post of INITIAL_DEMO_POSTS) {
    const id = sanitizeId(`${post.id}_${suffix}`);
    batch.set(doc(db, 'posts', id), {
      ownerId: uid,
      title: post.title,
      hook: post.hook,
      caption: post.caption,
      callToAction: post.callToAction,
      hashtags: post.hashtags,
      channels: post.channels,
      mediaUrl: post.mediaUrl,
      aspectRatio: post.aspectRatio,
      status: post.status,
      scheduledFor: post.scheduledFor,
      publishReceiptId: post.publishReceiptId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const camp of INITIAL_DEMO_CAMPAIGNS) {
    const id = sanitizeId(`${camp.id}_${suffix}`);
    campIdMap.set(camp.id, id);
    batch.set(doc(db, 'campaigns', id), {
      ownerId: uid,
      name: camp.name,
      objective: camp.objective,
      channels: camp.channels,
      status: camp.status,
      dailyBudget: camp.dailyBudget,
      totalSpend: camp.totalSpend,
      impressions: camp.impressions,
      clicks: camp.clicks,
      conversions: camp.conversions,
      roas: camp.roas,
      targetAudience: camp.targetAudience,
      linkedPostId: camp.linkedPostId ? sanitizeId(`${camp.linkedPostId}_${suffix}`) : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const ch of INITIAL_DEMO_CHARACTERS) {
    const id = sanitizeId(`${ch.id}_${suffix}`);
    charIdMap.set(ch.id, id);
    batch.set(doc(db, 'characters', id), {
      ownerId: uid,
      name: ch.name,
      role: ch.role,
      archetype: ch.archetype,
      ageRange: ch.ageRange,
      status: ch.status,
      masterSeed: ch.masterSeed,
      modelProfile: ch.modelProfile,
      consistencyPrompt: ch.consistencyPrompt,
      negativePrompt: ch.negativePrompt,
      bio: ch.bio,
      voiceTone: ch.voiceTone,
      appearance: ch.appearance,
      wardrobe: ch.wardrobe,
      lightingStyle: ch.lightingStyle,
      catchphrases: ch.catchphrases,
      paletteHexes: ch.paletteHexes,
      campaignIds: ch.campaignIds.map((cid) => campIdMap.get(cid) || cid),
      primaryImageUrl: ch.primaryImageUrl,
      referenceSheets: ch.referenceSheets,
      seedPresets: ch.seedPresets,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const folder of INITIAL_DEMO_FOLDERS) {
    const mappedCampId = campIdMap.get(folder.campaignId) || sanitizeId(`${folder.campaignId}_${suffix}`);
    batch.set(doc(db, 'campaignFolders', mappedCampId), {
      ownerId: uid,
      campaignId: mappedCampId,
      brief: folder.brief,
      visualDirection: folder.visualDirection,
      brandNotes: folder.brandNotes,
      assignedCharacterIds: folder.assignedCharacterIds.map((cid) => charIdMap.get(cid) || cid),
      deliverables: folder.deliverables,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const asset of INITIAL_DEMO_ASSETS) {
    const id = sanitizeId(`${asset.id}_${suffix}`);
    const mappedCampId = campIdMap.get(asset.campaignId) || sanitizeId(`${asset.campaignId}_${suffix}`);
    batch.set(doc(db, 'campaignAssets', id), {
      ownerId: uid,
      campaignId: mappedCampId,
      name: asset.name,
      assetType: asset.assetType,
      source: asset.source,
      mediaUrl: asset.mediaUrl,
      aspectRatio: asset.aspectRatio,
      dimensions: asset.dimensions,
      durationSec: asset.durationSec,
      notes: asset.notes,
      tags: asset.tags,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspace_seed');
  }
}

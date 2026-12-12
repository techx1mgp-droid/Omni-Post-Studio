import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  Check,
  Clapperboard,
  Copy,
  Dices,
  FolderOpen,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { STUDIO_CREATIVE_LIBRARY } from '../data/demoWorkspace';
import {
  BLUEPRINT_LIMITS,
  type AdCampaign,
  type AiRoutingPreference,
  type AspectRatioOption,
  type CharacterBible,
  type CharacterReferenceSheet,
  type CharacterSeedPreset,
} from '../types/studio';
import { MediaFrame } from './MediaFrame';

type BibleSubTab = 'references' | 'bible' | 'prompts';

interface CharacterBibleViewProps {
  characters: CharacterBible[];
  campaigns: AdCampaign[];
  selectedCharacterId: string | null;
  aiRouting: AiRoutingPreference;
  onSelectCharacterId: (id: string | null) => void;
  onCreateCharacter: (
    payload: Omit<CharacterBible, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ) => Promise<CharacterBible>;
  onUpdateCharacter: (character: CharacterBible) => Promise<void>;
  onDeleteCharacter: (characterId: string) => Promise<void>;
  onOpenImageInStudio: (url: string, aspect: AspectRatioOption) => void;
  onOpenVideoInStudio: (url: string, promptHint?: string) => void;
  onOpenCampaignFolder: (campaignId: string) => void;
}

const MODEL_PROFILES = [
  'omniroute/flux-editorial-v2',
  'omniroute/flux-motion-pro',
  'fal-ai/flux/dev',
  'replicate/flux-1.1-pro',
  'gemini-4-hydrogen',
];

function randomSeed(): number {
  return Math.floor(10_000_000 + Math.random() * 890_000_000);
}

export function CharacterBibleView({
  characters,
  campaigns,
  selectedCharacterId,
  aiRouting,
  onSelectCharacterId,
  onCreateCharacter,
  onUpdateCharacter,
  onDeleteCharacter,
  onOpenImageInStudio,
  onOpenVideoInStudio,
  onOpenCampaignFolder,
}: CharacterBibleViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [subTab, setSubTab] = useState<BibleSubTab>('references');
  const [showAiBuilder, setShowAiBuilder] = useState(false);

  // AI Draft state
  const [aiConcept, setAiConcept] = useState('');
  const [aiCampaignName, setAiCampaignName] = useState(campaigns[0]?.name || '');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [routedViaNote, setRoutedViaNote] = useState<string | null>(null);

  // Selected character local editor draft
  const activeCharacter =
    characters.find((c) => c.id === selectedCharacterId) || characters[0] || null;
  const [draft, setDraft] = useState<CharacterBible | null>(activeCharacter);
  const [catchphraseText, setCatchphraseText] = useState('');
  const [paletteText, setPaletteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Add reference image sheet form
  const [newRefLabel, setNewRefLabel] = useState('');
  const [newRefAngle, setNewRefAngle] = useState('3/4 Editorial Portrait');
  const [newRefSeed, setNewRefSeed] = useState('');
  const [newRefNotes, setNewRefNotes] = useState('');
  const [newRefImageUrl, setNewRefImageUrl] = useState(STUDIO_CREATIVE_LIBRARY[0].url);
  const refFileInputRef = useRef<HTMLInputElement | null>(null);

  // Add seed preset form
  const [newSeedLabel, setNewSeedLabel] = useState('');
  const [newSeedValue, setNewSeedValue] = useState('');
  const [newSeedExpr, setNewSeedExpr] = useState('');
  const [newSeedNotes, setNewSeedNotes] = useState('');

  useEffect(() => {
    if (activeCharacter) {
      setDraft(activeCharacter);
      setCatchphraseText(activeCharacter.catchphrases.join('\n'));
      setPaletteText(activeCharacter.paletteHexes.join(', '));
      setNewRefSeed(String(activeCharacter.masterSeed + 42));
      setNewSeedValue(String(activeCharacter.masterSeed + 108));
    } else {
      setDraft(null);
    }
  }, [activeCharacter?.id, activeCharacter?.updatedAtIso]);

  const notify = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(null), 3000);
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      notify('Copy failed—select and copy manually.');
    }
  };

  const filteredCharacters = characters.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q) ||
      c.archetype.toLowerCase().includes(q) ||
      String(c.masterSeed).includes(q) ||
      c.modelProfile.toLowerCase().includes(q)
    );
  });

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const parsedCatchphrases = catchphraseText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      const parsedPalette = paletteText
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => /^#[0-9a-fA-F]{3,8}$/.test(s))
        .slice(0, 8);

      const updated: CharacterBible = {
        ...draft,
        catchphrases: parsedCatchphrases,
        paletteHexes: parsedPalette.length > 0 ? parsedPalette : draft.paletteHexes,
      };
      await onUpdateCharacter(updated);
      notify(`Saved Character Bible for ${updated.name}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBlankCharacter = async () => {
    const seed = randomSeed();
    const created = await onCreateCharacter({
      name: 'New Brand Persona',
      role: 'Campaign Spokesperson',
      archetype: 'Editorial Lead',
      ageRange: '28–35',
      status: 'active',
      masterSeed: seed,
      modelProfile: 'omniroute/flux-editorial-v2',
      consistencyPrompt:
        'Editorial commercial portrait, authentic skin texture, natural daylight, 85mm prime lens, tailored neutral wardrobe',
      negativePrompt: 'plastic airbrushed skin, neon glow, distorted hands, stock photo grin',
      bio: 'Describe character background, product credibility, and campaign narrative role.',
      voiceTone: 'Direct, warm, authoritative without jargon.',
      appearance: 'Specify facial structure, hair, eye color, and distinguishing features.',
      wardrobe: 'Specify signature silhouettes, fabrics, and accessories.',
      lightingStyle: 'Soft natural window light, subtle film grain, shallow depth of field.',
      catchphrases: ['Designed for real daily use.'],
      paletteHexes: ['#0F172A', '#475569', '#E2E8F0', '#2563EB'],
      campaignIds: [],
      primaryImageUrl: STUDIO_CREATIVE_LIBRARY[0].url,
      referenceSheets: [
        {
          id: `ref_${Date.now()}`,
          label: 'Initial Reference',
          angle: 'Front Portrait',
          imageUrl: STUDIO_CREATIVE_LIBRARY[0].url,
          seed,
          notes: 'Replace with uploaded or generated portrait lock.',
        },
      ],
      seedPresets: [
        {
          label: 'Hero Smile',
          seed,
          expression: 'Warm direct lens contact',
          notes: 'Primary campaign thumbnail seed.',
        },
      ],
    });
    onSelectCharacterId(created.id);
    setSubTab('bible');
    notify('Created new Character Bible.');
  };

  const handleAiGenerateCharacter = async () => {
    if (aiConcept.trim().length < 4) return;
    setAiGenerating(true);
    setAiError(null);
    setRoutedViaNote(null);
    try {
      const resp = await fetch('/api/ai/generate-character-bible', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept: aiConcept,
          campaignName: aiCampaignName,
          provider: aiRouting.provider,
          modelOverride: aiRouting.modelOverride || undefined,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        routedVia?: string;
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
        seedPresets: CharacterSeedPreset[];
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to synthesize character bible.');
      }

      const defaultPortrait = STUDIO_CREATIVE_LIBRARY[0].url;
      const created = await onCreateCharacter({
        name: data.name || 'Synthesized Persona',
        role: data.role || 'Brand Ambassador',
        archetype: data.archetype || 'Editorial Specialist',
        ageRange: data.ageRange || '28–34',
        status: 'active',
        masterSeed: data.masterSeed || randomSeed(),
        modelProfile: data.modelProfile || 'omniroute/flux-editorial-v2',
        consistencyPrompt: data.consistencyPrompt || '',
        negativePrompt: data.negativePrompt || '',
        bio: data.bio || '',
        voiceTone: data.voiceTone || '',
        appearance: data.appearance || '',
        wardrobe: data.wardrobe || '',
        lightingStyle: data.lightingStyle || '',
        catchphrases: data.catchphrases || [],
        paletteHexes: data.paletteHexes || ['#0F172A', '#334155', '#E2E8F0', '#2563EB'],
        campaignIds: [],
        primaryImageUrl: defaultPortrait,
        referenceSheets: [
          {
            id: `ref_${Date.now()}`,
            label: 'Master Seed Anchor',
            angle: '3/4 Front Portrait',
            imageUrl: defaultPortrait,
            seed: data.masterSeed || randomSeed(),
            notes: 'Upload or generate matching portrait using the locked consistency prompt.',
          },
        ],
        seedPresets: data.seedPresets || [],
      });
      onSelectCharacterId(created.id);
      setShowAiBuilder(false);
      setAiConcept('');
      setRoutedViaNote(data.routedVia || null);
      notify(`Character Bible "${created.name}" drafted via ${data.routedVia || 'AI'}.`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate character bible.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleUploadReferenceImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setNewRefImageUrl(url);
    if (!newRefLabel.trim()) {
      setNewRefLabel(file.name.replace(/\.[^.]+$/, '').slice(0, 60));
    }
  };

  const handleAddReferenceSheet = async () => {
    if (!draft || !newRefLabel.trim()) return;
    const sheet: CharacterReferenceSheet = {
      id: `ref_${Date.now()}`,
      label: newRefLabel.trim().slice(0, 80),
      angle: newRefAngle.trim().slice(0, 60) || 'Portrait',
      imageUrl: newRefImageUrl,
      seed: Math.max(
        1,
        Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(newRefSeed) || draft.masterSeed)),
      ),
      notes: newRefNotes.trim().slice(0, 240),
    };
    const updated: CharacterBible = {
      ...draft,
      referenceSheets: [...draft.referenceSheets, sheet].slice(0, 12),
    };
    setDraft(updated);
    await onUpdateCharacter(updated);
    setNewRefLabel('');
    setNewRefNotes('');
    setNewRefSeed(String(sheet.seed + 37));
    notify(`Added reference frame "${sheet.label}" to database.`);
  };

  const handleRemoveReferenceSheet = async (refId: string) => {
    if (!draft) return;
    const updated: CharacterBible = {
      ...draft,
      referenceSheets: draft.referenceSheets.filter((r) => r.id !== refId),
    };
    setDraft(updated);
    await onUpdateCharacter(updated);
  };

  const handleSetPrimaryPortrait = async (imageUrl: string, seed?: number) => {
    if (!draft) return;
    const updated: CharacterBible = {
      ...draft,
      primaryImageUrl: imageUrl,
      masterSeed: seed ?? draft.masterSeed,
    };
    setDraft(updated);
    await onUpdateCharacter(updated);
    notify('Updated canonical portrait & master seed lock.');
  };

  const handleAddSeedPreset = async () => {
    if (!draft || !newSeedLabel.trim()) return;
    const preset: CharacterSeedPreset = {
      label: newSeedLabel.trim().slice(0, 80),
      seed: Math.max(
        1,
        Math.min(BLUEPRINT_LIMITS.masterSeedMax, Math.trunc(Number(newSeedValue) || randomSeed())),
      ),
      expression: newSeedExpr.trim().slice(0, 120) || 'Natural editorial',
      notes: newSeedNotes.trim().slice(0, 240),
    };
    const updated: CharacterBible = {
      ...draft,
      seedPresets: [...draft.seedPresets, preset].slice(0, 12),
    };
    setDraft(updated);
    await onUpdateCharacter(updated);
    setNewSeedLabel('');
    setNewSeedExpr('');
    setNewSeedNotes('');
    setNewSeedValue(String(preset.seed + 53));
    notify(`Saved seed preset "${preset.label}" (${preset.seed}).`);
  };

  const handleRemoveSeedPreset = async (index: number) => {
    if (!draft) return;
    const updated: CharacterBible = {
      ...draft,
      seedPresets: draft.seedPresets.filter((_, i) => i !== index),
    };
    setDraft(updated);
    await onUpdateCharacter(updated);
  };

  const rebuildConsistencyPrompt = () => {
    if (!draft) return;
    const assembled = [
      `${draft.name}, ${draft.ageRange} ${draft.role}`,
      draft.appearance,
      draft.wardrobe ? `wearing ${draft.wardrobe}` : '',
      draft.lightingStyle,
      `consistent identity lock, seed ${draft.masterSeed}`,
    ]
      .filter(Boolean)
      .join(', ')
      .slice(0, BLUEPRINT_LIMITS.consistencyPromptMax);
    setDraft({ ...draft, consistencyPrompt: assembled });
    notify('Rebuilt canonical consistency prompt from Bible specs.');
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Character Bibles & Reference Seed Database
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {characters.length} canonical characters · Locked generation seeds, multi-angle image reference sheets, and prompt DNA
            {routedViaNote ? ` · Last AI draft via ${routedViaNote}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAiBuilder((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Draft Character Bible
          </button>
          <button
            type="button"
            onClick={() => void handleCreateBlankCharacter()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Character
          </button>
        </div>
      </div>

      {/* AI Character Bible Synthesizer */}
      {showAiBuilder && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Synthesize Complete Character Bible & Seed Matrix
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Active AI Route: <span className="font-mono text-slate-700">{aiRouting.provider}</span>
                {aiRouting.modelOverride ? ` (${aiRouting.modelOverride})` : ''} · Generates bio, wardrobe, lighting specs, consistency prompt, and 3 expression seeds
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAiBuilder(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Character Concept & Product Role
              </label>
              <input
                type="text"
                value={aiConcept}
                onChange={(e) => setAiConcept(e.target.value)}
                placeholder="e.g. Nordic industrial watchmaker presenting a matte titanium field watch in crisp architectural daylight..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Ad Campaign (Optional)
              </label>
              <select
                value={aiCampaignName}
                onChange={(e) => setAiCampaignName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              >
                <option value="">General Brand Roster</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {aiError && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {aiError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleAiGenerateCharacter()}
              disabled={aiGenerating || aiConcept.trim().length < 4}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              {aiGenerating ? 'Drafting Character Bible...' : 'Generate Full Bible & Seeds'}
            </button>
          </div>
        </div>
      )}

      {statusToast && (
        <div role="status" className="bg-slate-900 text-white rounded-xl px-4 py-2.5 text-xs">
          {statusToast}
        </div>
      )}

      {/* Main Master-Detail Database Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Character Database Roster */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search character, role, or seed..."
                className="w-full pl-9 pr-3 py-2 text-xs text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[760px] overflow-y-auto">
            {filteredCharacters.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No characters match "{searchQuery}".
              </div>
            ) : (
              filteredCharacters.map((char) => {
                const selected = draft?.id === char.id;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => onSelectCharacterId(char.id)}
                    className={`w-full p-4 text-left flex items-center gap-3.5 transition-colors ${
                      selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-14 aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 shrink-0">
                      <MediaFrame
                        src={char.primaryImageUrl}
                        alt={char.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">{char.name}</p>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                          {char.referenceSheets.length} refs
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 truncate">{char.role}</p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                        Seed {char.masterSeed} · {char.seedPresets.length} variants
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Detailed Character Bible & Reference Inspector */}
        {draft ? (
          <div className="lg:col-span-8 space-y-6">
            {/* Character Identity Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="w-32 sm:w-36 aspect-[3/4] rounded-xl overflow-hidden bg-slate-100 shrink-0">
                  <MediaFrame
                    src={draft.primaryImageUrl}
                    alt={draft.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {draft.archetype} · Age {draft.ageRange} ·{' '}
                        <span className="capitalize font-medium text-emerald-700">{draft.status}</span>
                      </p>
                      <h3 className="text-xl font-bold text-slate-900 mt-0.5">{draft.name}</h3>
                      <p className="text-sm text-slate-600">{draft.role}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveDraft()}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {saving ? 'Saving...' : 'Save Bible'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteCharacter(draft.id)}
                        className="p-2 text-slate-400 hover:text-red-700 border border-slate-200 rounded-lg"
                        aria-label={`Delete ${draft.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Master Seed & Model Lock Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Locked Master Seed
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={BLUEPRINT_LIMITS.masterSeedMax}
                          value={draft.masterSeed}
                          onChange={(e) =>
                            setDraft({ ...draft, masterSeed: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-blue-700"
                        />
                        <button
                          type="button"
                          onClick={() => void copyText('master_seed', String(draft.masterSeed))}
                          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg shrink-0"
                          title="Copy seed"
                        >
                          {copiedKey === 'master_seed' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, masterSeed: randomSeed() })}
                          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg shrink-0"
                          title="Roll new master seed"
                        >
                          <Dices className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Consistency Model Profile
                      </label>
                      <select
                        value={draft.modelProfile}
                        onChange={(e) => setDraft({ ...draft, modelProfile: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-700"
                      >
                        {MODEL_PROFILES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Color Palette + Direct Studio Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      {draft.paletteHexes.map((hex, i) => (
                        <div key={`${hex}_${i}`} className="flex items-center gap-1 text-[11px] font-mono text-slate-600">
                          <span
                            className="w-4 h-4 rounded-sm border border-slate-200 inline-block"
                            style={{ backgroundColor: hex }}
                          />
                          <span>{hex}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenImageInStudio(draft.primaryImageUrl, '4:5')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        Edit in Image Studio
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenVideoInStudio(draft.primaryImageUrl, draft.consistencyPrompt)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                      >
                        <Clapperboard className="w-3.5 h-3.5" />
                        Animate Character
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sub-Navigation Tabs */}
              <div className="pt-4 border-t border-slate-100">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      {
                        id: 'references',
                        label: `Reference Sheets & Seeds (${draft.referenceSheets.length})`,
                        icon: KeyRound,
                      },
                      { id: 'bible', label: 'Full Character Bible', icon: BookOpen },
                      { id: 'prompts', label: 'Prompt DNA & Campaigns', icon: Sparkles },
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
              </div>
            </div>

            {/* SUB-TAB 1: REFERENCE SHEETS & SEED DATABASE */}
            {subTab === 'references' && (
              <div className="space-y-6">
                {/* Reference Image Gallery */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Character Reference Image Database
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Multi-angle face, wardrobe, and product pairing locks with individual seed records
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {draft.referenceSheets.length}/12 frames
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {draft.referenceSheets.map((ref) => {
                      const isPrimary = ref.imageUrl === draft.primaryImageUrl;
                      return (
                        <div
                          key={ref.id}
                          className="border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                        >
                          <div className="flex gap-3.5 p-3.5">
                            <div className="w-24 aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 shrink-0">
                              <MediaFrame
                                src={ref.imageUrl}
                                alt={ref.label}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {ref.label}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveReferenceSheet(ref.id)}
                                  className="text-slate-400 hover:text-red-700 shrink-0"
                                  aria-label={`Remove ${ref.label}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {ref.angle} {isPrimary ? '· Primary Lock' : ''}
                              </p>
                              <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-800 tabular-nums">
                                <span>Seed: {ref.seed}</span>
                                <button
                                  type="button"
                                  onClick={() => void copyText(ref.id, String(ref.seed))}
                                  className="text-slate-400 hover:text-slate-900"
                                  title="Copy frame seed"
                                >
                                  {copiedKey === ref.id ? (
                                    <Check className="w-3 h-3 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                              {ref.notes && (
                                <p className="text-[11px] text-slate-600 line-clamp-2">{ref.notes}</p>
                              )}
                            </div>
                          </div>

                          <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenImageInStudio(ref.imageUrl, '4:5')}
                                className="text-[11px] font-medium text-slate-700 hover:text-blue-700"
                              >
                                Edit Frame
                              </button>
                              <span className="text-slate-300">·</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenVideoInStudio(ref.imageUrl, `${draft.consistencyPrompt} (${ref.angle})`)
                                }
                                className="text-[11px] font-medium text-slate-700 hover:text-blue-700"
                              >
                                Start Frame
                              </button>
                            </div>
                            {!isPrimary && (
                              <button
                                type="button"
                                onClick={() => void handleSetPrimaryPortrait(ref.imageUrl, ref.seed)}
                                className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                              >
                                Set Primary
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add New Reference Image Form */}
                  <div className="pt-5 border-t border-slate-100 space-y-3">
                    <p className="text-xs font-semibold text-slate-900">
                      Import or Add Character Reference Frame
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] text-slate-500 mb-1">Frame Label</label>
                        <input
                          type="text"
                          value={newRefLabel}
                          onChange={(e) => setNewRefLabel(e.target.value)}
                          placeholder="e.g. Left Profile Close-Up"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-1">Angle / Shot</label>
                        <input
                          type="text"
                          value={newRefAngle}
                          onChange={(e) => setNewRefAngle(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-1">Seed</label>
                        <input
                          type="number"
                          value={newRefSeed}
                          onChange={(e) => setNewRefSeed(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-700"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center gap-1.5">
                        <input
                          ref={refFileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleUploadReferenceImage}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => refFileInputRef.current?.click()}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Upload
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAddReferenceSheet()}
                          disabled={!newRefLabel.trim()}
                          className="px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={newRefNotes}
                      onChange={(e) => setNewRefNotes(e.target.value)}
                      placeholder="Usage notes (e.g. Pair with warm lens flare for TikTok hook)..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>

                {/* Seed Variants Table */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      Expression & Pose Seed Bank
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Deterministic seed numbers mapped to specific facial expressions and shot setups
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                          <th className="py-2 pr-3">Variant Label</th>
                          <th className="py-2 px-3">Seed</th>
                          <th className="py-2 px-3">Expression / Pose</th>
                          <th className="py-2 px-3">Notes</th>
                          <th className="py-2 pl-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {draft.seedPresets.map((sp, idx) => (
                          <tr key={`${sp.seed}_${idx}`}>
                            <td className="py-2.5 pr-3 font-medium text-slate-900">{sp.label}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                              {sp.seed}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{sp.expression}</td>
                            <td className="py-2.5 px-3 text-slate-500">{sp.notes}</td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void copyText(`sp_${idx}`, String(sp.seed))}
                                className="text-blue-700 hover:text-blue-900 mr-2.5 font-medium"
                              >
                                {copiedKey === `sp_${idx}` ? 'Copied' : 'Copy'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemoveSeedPreset(idx)}
                                className="text-slate-400 hover:text-red-700"
                                aria-label={`Remove ${sp.label}`}
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-slate-100">
                    <input
                      type="text"
                      value={newSeedLabel}
                      onChange={(e) => setNewSeedLabel(e.target.value)}
                      placeholder="Variant name..."
                      className="sm:col-span-3 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="number"
                      value={newSeedValue}
                      onChange={(e) => setNewSeedValue(e.target.value)}
                      placeholder="Seed #"
                      className="sm:col-span-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono text-slate-900"
                    />
                    <input
                      type="text"
                      value={newSeedExpr}
                      onChange={(e) => setNewSeedExpr(e.target.value)}
                      placeholder="Expression / camera angle..."
                      className="sm:col-span-3 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={newSeedNotes}
                      onChange={(e) => setNewSeedNotes(e.target.value)}
                      placeholder="Notes..."
                      className="sm:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddSeedPreset()}
                      disabled={!newSeedLabel.trim()}
                      className="sm:col-span-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                    >
                      Add Seed
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 2: FULL CHARACTER BIBLE */}
            {subTab === 'bible' && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Character Name
                    </label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.characterNameMax}
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Campaign Role
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={draft.role}
                      onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Persona Archetype
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={draft.archetype}
                      onChange={(e) => setDraft({ ...draft, archetype: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Age Range / Demographic
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draft.ageRange}
                      onChange={(e) => setDraft({ ...draft, ageRange: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Character Backstory & Brand Narrative
                  </label>
                  <textarea
                    rows={3}
                    maxLength={BLUEPRINT_LIMITS.bioMax}
                    value={draft.bio}
                    onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Physical Appearance & Traits
                    </label>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={draft.appearance}
                      onChange={(e) => setDraft({ ...draft, appearance: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Signature Wardrobe & Styling
                    </label>
                    <textarea
                      rows={3}
                      maxLength={800}
                      value={draft.wardrobe}
                      onChange={(e) => setDraft({ ...draft, wardrobe: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Voice & Dialogue Cadence
                    </label>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={draft.voiceTone}
                      onChange={(e) => setDraft({ ...draft, voiceTone: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Camera Lens & Lighting Signature
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={draft.lightingStyle}
                      onChange={(e) => setDraft({ ...draft, lightingStyle: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Signature Ad Hooks / Catchphrases (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={catchphraseText}
                      onChange={(e) => setCatchphraseText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Wardrobe & Color Palette (comma-separated Hex)
                    </label>
                    <input
                      type="text"
                      value={paletteText}
                      onChange={(e) => setPaletteText(e.target.value)}
                      placeholder="#F5F0E8, #D8C7B2, #5A4A3A, #1F2937"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                    <p className="text-[11px] text-slate-500 mt-2">
                      Click Save Bible above to commit edits to Firestore or demo state.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 3: PROMPT DNA & LINKED CAMPAIGNS */}
            {subTab === 'prompts' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Canonical Consistency Prompt & Seed Payload
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={rebuildConsistencyPrompt}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        Rebuild from Bible
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            'full_prompt',
                            `${draft.consistencyPrompt}\n--seed ${draft.masterSeed}\n--no ${draft.negativePrompt}`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                      >
                        {copiedKey === 'full_prompt' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy Prompt + Seed
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Positive Identity Prompt
                    </label>
                    <textarea
                      rows={4}
                      maxLength={BLUEPRINT_LIMITS.consistencyPromptMax}
                      value={draft.consistencyPrompt}
                      onChange={(e) => setDraft({ ...draft, consistencyPrompt: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Negative Exclusions
                    </label>
                    <textarea
                      rows={2}
                      maxLength={BLUEPRINT_LIMITS.negativePromptMax}
                      value={draft.negativePrompt}
                      onChange={(e) => setDraft({ ...draft, negativePrompt: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-700"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-medium text-slate-500">
                        External Gateway Seed Payload (OmniRoute / Fal / Replicate)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            'json_payload',
                            JSON.stringify(
                              {
                                model: draft.modelProfile,
                                seed: draft.masterSeed,
                                prompt: draft.consistencyPrompt,
                                negative_prompt: draft.negativePrompt,
                                reference_images: draft.referenceSheets.map((r) => ({
                                  angle: r.angle,
                                  seed: r.seed,
                                  url: r.imageUrl,
                                })),
                              },
                              null,
                              2,
                            ),
                          )
                        }
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                      >
                        {copiedKey === 'json_payload' ? 'Copied JSON' : 'Copy JSON'}
                      </button>
                    </div>
                    <pre className="bg-slate-950 text-slate-200 rounded-lg p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                      {JSON.stringify(
                        {
                          model: draft.modelProfile,
                          seed: draft.masterSeed,
                          prompt: draft.consistencyPrompt.slice(0, 140) + '...',
                          reference_count: draft.referenceSheets.length,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </div>
                </div>

                {/* Linked Campaign Folders */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Assigned Ad Campaign Project Folders
                  </h4>
                  <div className="divide-y divide-slate-100">
                    {campaigns.map((camp) => {
                      const assigned = draft.campaignIds.includes(camp.id);
                      return (
                        <div
                          key={camp.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {camp.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {camp.status} · {camp.objective.replace('_', ' ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenCampaignFolder(camp.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                            >
                              <FolderOpen className="w-3 h-3" />
                              Open Folder
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextIds = assigned
                                  ? draft.campaignIds.filter((id) => id !== camp.id)
                                  : [...draft.campaignIds, camp.id];
                                const updated = { ...draft, campaignIds: nextIds };
                                setDraft(updated);
                                await onUpdateCharacter(updated);
                              }}
                              className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md ${
                                assigned
                                  ? 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                                  : 'text-slate-600 border border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {assigned ? 'Assigned' : 'Assign'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-12 text-center">
            <p className="text-sm font-semibold text-slate-900">No Character Bibles yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Create your first Character Bible with locked generation seeds and image reference sheets.
            </p>
            <button
              type="button"
              onClick={() => void handleCreateBlankCharacter()}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
            >
              Create First Character
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

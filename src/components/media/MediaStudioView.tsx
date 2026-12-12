import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Clapperboard,
  FolderPlus,
  Image as ImageIcon,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  AdCampaign,
  AspectRatioOption,
  CampaignAsset,
  CharacterBible,
  ImportedMediaItem,
} from '../../types/studio';
import { MediaFrame } from '../MediaFrame';
import { ImageEditorPanel } from './ImageEditorPanel';
import { VideoStudioPanel } from './VideoStudioPanel';

interface MediaStudioViewProps {
  initialImageUrl: string;
  initialAspectRatio: AspectRatioOption;
  initialStudioMode?: 'image' | 'video';
  initialVideoClipUrl?: string | null;
  initialPromptHint?: string;
  campaigns: AdCampaign[];
  characters: CharacterBible[];
  importedMedia: ImportedMediaItem[];
  onRegisterImportedMedia: (item: ImportedMediaItem) => void;
  onSaveAssetToCampaign: (
    asset: Omit<CampaignAsset, 'id' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
  ) => Promise<void>;
  onApplyImageToPost: (dataUrl: string, aspectRatio: AspectRatioOption) => void;
  onApplyVideoToPost: (videoUrl: string, aspectRatio: AspectRatioOption) => void;
  onApplyCopyToPost: (copy: {
    title: string;
    hook: string;
    caption: string;
    callToAction: string;
    hashtags: string[];
  }) => void;
}

function detectAspect(w: number, h: number): AspectRatioOption {
  if (!w || !h) return '4:5';
  const ratio = w / h;
  if (ratio > 1.35) return '16:9';
  if (ratio < 0.68) return '9:16';
  if (ratio < 0.9) return '4:5';
  return '1:1';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaStudioView({
  initialImageUrl,
  initialAspectRatio,
  initialStudioMode,
  initialVideoClipUrl,
  initialPromptHint,
  campaigns,
  characters,
  importedMedia,
  onRegisterImportedMedia,
  onSaveAssetToCampaign,
  onApplyImageToPost,
  onApplyVideoToPost,
  onApplyCopyToPost,
}: MediaStudioViewProps) {
  const [studioMode, setStudioMode] = useState<'image' | 'video'>(initialStudioMode || 'image');
  const [workingImageUrl, setWorkingImageUrl] = useState(initialImageUrl);
  const [workingAspect, setWorkingAspect] = useState<AspectRatioOption>(initialAspectRatio);
  const [videoStartFrame, setVideoStartFrame] = useState(initialImageUrl);
  const [videoClipUrl, setVideoClipUrl] = useState<string | null>(initialVideoClipUrl || null);
  const [videoPromptHint, setVideoPromptHint] = useState<string | undefined>(initialPromptHint);

  // Import Drawer & Drag-and-Drop State
  const [showImportDrawer, setShowImportDrawer] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [targetCampaignId, setTargetCampaignId] = useState(campaigns[0]?.id || '');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [showCharacterPicker, setShowCharacterPicker] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialImageUrl) {
      setWorkingImageUrl(initialImageUrl);
      setVideoStartFrame(initialImageUrl);
    }
  }, [initialImageUrl]);

  useEffect(() => {
    if (initialStudioMode) setStudioMode(initialStudioMode);
  }, [initialStudioMode]);

  useEffect(() => {
    if (initialVideoClipUrl) {
      setVideoClipUrl(initialVideoClipUrl);
      setStudioMode('video');
    }
  }, [initialVideoClipUrl]);

  useEffect(() => {
    if (initialPromptHint) {
      setVideoPromptHint(initialPromptHint);
    }
  }, [initialPromptHint]);

  const processImportedFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    let lastImage: ImportedMediaItem | null = null;
    let lastVideo: ImportedMediaItem | null = null;

    for (const file of list) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) continue;

      const url = URL.createObjectURL(file);
      let dimensions = isVideo ? '1080x1920' : '1080x1350';
      let aspect: AspectRatioOption = isVideo ? '9:16' : '4:5';
      let durationSec = 0;

      if (isImage) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            dimensions = `${img.naturalWidth}x${img.naturalHeight}`;
            aspect = detectAspect(img.naturalWidth, img.naturalHeight);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        });
      } else {
        await new Promise<void>((resolve) => {
          const vid = document.createElement('video');
          vid.preload = 'metadata';
          vid.onloadedmetadata = () => {
            dimensions = `${vid.videoWidth || 1080}x${vid.videoHeight || 1920}`;
            aspect = detectAspect(vid.videoWidth, vid.videoHeight);
            durationSec = Math.round(vid.duration || 0);
            resolve();
          };
          vid.onerror = () => resolve();
          vid.src = url;
        });
      }

      const item: ImportedMediaItem = {
        id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mediaType: isVideo ? 'video' : 'image',
        url,
        aspectRatio: aspect,
        dimensions,
        durationSec,
        sizeLabel: formatFileSize(file.size),
        importedAtIso: new Date().toISOString(),
      };
      onRegisterImportedMedia(item);

      if (targetCampaignId) {
        await onSaveAssetToCampaign({
          campaignId: targetCampaignId,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
          assetType: isVideo ? 'video' : 'image',
          source: 'imported',
          mediaUrl: url,
          aspectRatio: aspect,
          dimensions,
          durationSec,
          notes: `Imported via Media Studio (${item.sizeLabel})`,
          tags: ['imported', isVideo ? 'video' : 'image'],
        });
      }

      if (isVideo) lastVideo = item;
      else lastImage = item;
    }

    if (lastVideo) {
      setVideoClipUrl(lastVideo.url);
      setStudioMode('video');
      setImportFeedback(
        `Imported video "${lastVideo.name}" (${lastVideo.dimensions}) and loaded into Video Clip Editor.`,
      );
      setShowImportDrawer(false);
    } else if (lastImage) {
      setWorkingImageUrl(lastImage.url);
      setWorkingAspect(lastImage.aspectRatio);
      setVideoStartFrame(lastImage.url);
      setStudioMode('image');
      setImportFeedback(
        `Imported image "${lastImage.name}" (${lastImage.dimensions}) and loaded into Image Studio.`,
      );
      setShowImportDrawer(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void processImportedFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processImportedFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Mode & Media Importer Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Full Media & AI Creative Studio
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Import Video/Image · Image Editing · Text → Image · Image → Image · Image → Text · Start/End Frame Animation · Video Clip Editor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={importInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShowImportDrawer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Video / Image
          </button>

          <button
            type="button"
            onClick={() => setShowCharacterPicker((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            Character Refs ({characters.length})
          </button>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setStudioMode('image')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                studioMode === 'image'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Image Studio
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('video')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                studioMode === 'video'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clapperboard className="w-3.5 h-3.5" />
              Video & Motion Studio
            </button>
          </div>
        </div>
      </div>

      {importFeedback && (
        <div
          role="status"
          className="bg-slate-900 text-white rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-4"
        >
          <span>{importFeedback}</span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="text-slate-300 hover:text-white"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Drag & Drop Media Import Hub */}
      {showImportDrawer && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Import Video or Image Files into Studio
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Supports MP4, WebM, MOV videos and PNG, JPG, WebP images. Auto-detects resolution, duration, and aspect ratio.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600 flex items-center gap-1.5">
                <FolderPlus className="w-3.5 h-3.5 text-slate-400" />
                Also save to folder:
                <select
                  value={targetCampaignId}
                  onChange={(e) => setTargetCampaignId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                >
                  <option value="">Studio Session Only</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setShowImportDrawer(false)}
                className="p-1.5 text-slate-400 hover:text-slate-800"
                aria-label="Close import drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => importInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') importInputRef.current?.click();
            }}
            className={`cursor-pointer border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              isDragging
                ? 'border-blue-700 bg-blue-50/60'
                : 'border-slate-300 hover:border-blue-700 bg-slate-50/50'
            }`}
          >
            <Upload className="w-7 h-7 text-blue-700 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 mt-3">
              Drop video or image files here, or click to browse
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Videos open directly in the Clip Editor (trim, speed, grading, frame capture). Images open in the Image Studio & Start Frame picker.
            </p>
          </div>

          {importedMedia.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-900">
                Imported Media Tray ({importedMedia.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {importedMedia.map((item) => (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-lg p-2.5 flex items-center gap-3"
                  >
                    <div className="w-12 h-12 rounded-md overflow-hidden bg-slate-900 shrink-0">
                      {item.mediaType === 'video' ? (
                        <video src={item.url} muted className="w-full h-full object-cover" />
                      ) : (
                        <MediaFrame
                          src={item.url}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {item.dimensions} · {item.sizeLabel}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        {item.mediaType === 'video' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setVideoClipUrl(item.url);
                              setStudioMode('video');
                              setShowImportDrawer(false);
                            }}
                            className="text-[11px] font-medium text-blue-700 hover:underline"
                          >
                            Edit Video
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setWorkingImageUrl(item.url);
                                setWorkingAspect(item.aspectRatio);
                                setStudioMode('image');
                                setShowImportDrawer(false);
                              }}
                              className="text-[11px] font-medium text-blue-700 hover:underline"
                            >
                              Edit Image
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVideoStartFrame(item.url);
                                setStudioMode('video');
                                setShowImportDrawer(false);
                              }}
                              className="text-[11px] font-medium text-slate-600 hover:underline"
                            >
                              Animate
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Character Reference Quick Loader */}
      {showCharacterPicker && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-900">
              Load Canonical Character Reference & Seed Prompt into Studio
            </p>
            <button
              type="button"
              onClick={() => setShowCharacterPicker(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {characters.map((ch) => (
              <div
                key={ch.id}
                className="border border-slate-200 rounded-lg p-3 flex items-center gap-3"
              >
                <div className="w-12 aspect-[3/4] rounded-md overflow-hidden bg-slate-100 shrink-0">
                  <MediaFrame
                    src={ch.primaryImageUrl}
                    alt={ch.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold text-slate-900 truncate">{ch.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                    Seed {ch.masterSeed}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkingImageUrl(ch.primaryImageUrl);
                        setWorkingAspect('4:5');
                        setStudioMode('image');
                        setShowCharacterPicker(false);
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Image
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoStartFrame(ch.primaryImageUrl);
                        setVideoPromptHint(ch.consistencyPrompt);
                        setStudioMode('video');
                        setShowCharacterPicker(false);
                      }}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-700 hover:text-blue-700"
                    >
                      <Video className="w-3 h-3" />
                      Animate
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {studioMode === 'image' ? (
        <ImageEditorPanel
          initialImageUrl={workingImageUrl}
          initialAspectRatio={workingAspect}
          onApplyImageToPost={onApplyImageToPost}
          onApplyCopyToPost={onApplyCopyToPost}
          onSendToVideoStudio={(imgDataUrl, suggestedPrompt) => {
            setVideoStartFrame(imgDataUrl);
            setVideoPromptHint(suggestedPrompt);
            setStudioMode('video');
          }}
        />
      ) : (
        <VideoStudioPanel
          initialStartFrameUrl={videoStartFrame}
          initialPrompt={videoPromptHint}
          initialClipUrl={videoClipUrl}
          onAttachVideoToPost={onApplyVideoToPost}
          onCaptureFrameToImageEditor={(frameDataUrl) => {
            setWorkingImageUrl(frameDataUrl);
            setStudioMode('image');
          }}
        />
      )}
    </div>
  );
}

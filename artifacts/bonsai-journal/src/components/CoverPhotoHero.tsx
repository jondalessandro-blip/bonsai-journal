import { useRef, useState, useCallback, useEffect, useLayoutEffect } from "react";
import { Move, ZoomIn, ZoomOut, Check, X } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { useListTreePhotos, useUpdateTree } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  DEFAULT_COVER_POSITION,
  type CoverPosition,
} from "@/lib/coverPosition";
import { CoverImage } from "@/components/CoverImage";

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;

const DEFAULT_POS = DEFAULT_COVER_POSITION;

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function normalizePosition(serverPos: CoverPosition | null | undefined): CoverPosition {
  const position = serverPos ? { ...DEFAULT_POS, ...serverPos } : DEFAULT_POS;
  return {
    ...position,
    zoom: Math.max(position.zoom, MIN_ZOOM),
    frame: position.frame ?? "landscape",
    fit: position.fit ?? false,
  };
}

interface Props {
  treeId: string;
  serverPhotoUrl?: string | null;
  serverCoverPosition?: CoverPosition | null;
}

export function CoverPhotoHero({ treeId, serverPhotoUrl, serverCoverPosition }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const updateTree = useUpdateTree();

  const { data: photos = [] } = useListTreePhotos(treeId, {
    query: { queryKey: ["/api/trees", treeId, "photos"], enabled: !!treeId },
  });

  // Prefer the server-selected cover, falling back to the most recent photo
  // for older trees or while the selected photo is not present in the list.
  const coverPhoto =
    photos.find((photo) => photo.photoUrl === serverPhotoUrl) ??
    (photos.length > 0 ? photos[photos.length - 1] : null);

  const [isEditing, setIsEditing] = useState(false);
  const [pos, setPos] = useState<CoverPosition>(() => normalizePosition(serverCoverPosition));
  const [draft, setDraft] = useState<CoverPosition>(pos);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [frameScrollRequest, setFrameScrollRequest] = useState(0);
  const previousTreeId = useRef(treeId);
  const isEditingRef = useRef(isEditing);
  isEditingRef.current = isEditing;

  useLayoutEffect(() => {
    const treeChanged = previousTreeId.current !== treeId;
    if (treeChanged) {
      previousTreeId.current = treeId;
      setIsEditing(false);
      setSaveError(null);
    }
    if (isEditingRef.current && !treeChanged) return;
    const next = normalizePosition(serverCoverPosition);
    setPos(next);
    setDraft(next);
  }, [treeId, serverCoverPosition]);

  useEffect(() => {
    if (!isEditing) return;
    controlsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [isEditing, frameScrollRequest]);

  const isDragging = useRef(false);
  const dragAnchor = useRef<{ clientX: number; clientY: number; posX: number; posY: number } | null>(null);

  const startEdit = () => {
    const latest = normalizePosition(serverCoverPosition);
    setPos(latest);
    setDraft(latest);
    setSaveError(null);
    setIsEditing(true);
  };

  const cancel = () => {
    const latest = normalizePosition(serverCoverPosition);
    setPos(latest);
    setDraft(latest);
    setSaveError(null);
    setIsEditing(false);
  };

  const save = () => {
    const next = { ...draft };
    setSaveError(null);
    // Persist position AND sync cover photo fields so the collection
    // thumbnail always matches what's shown in the record header.
    updateTree.mutate(
      {
        id: treeId,
        data: {
          coverPosition: next,
          ...(coverPhoto ? { photoUrl: coverPhoto.photoUrl } : {}),
          ...(coverPhoto?.photoThumb ? { coverThumb: coverPhoto.photoThumb } : {}),
        },
      },
      {
        onSuccess: (updatedTree) => {
          const savedPosition = normalizePosition(updatedTree.coverPosition ?? next);
          setPos(savedPosition);
          setDraft(savedPosition);
          setIsEditing(false);
          setSaveError(null);
          queryClient.setQueryData(["/api/trees", treeId], {
            ...updatedTree,
            coverPosition: savedPosition,
          });
          queryClient.invalidateQueries({ queryKey: ["/api/trees"] });
        },
        onError: () => setSaveError("Couldn’t save position. Try again."),
      }
    );
  };

  const applyPreset = (preset: Partial<CoverPosition>) => {
    setDraft(d => ({ ...d, ...preset }));
  };

  const selectFrame = (frame: "portrait" | "landscape") => {
    if (draft.frame !== frame || draft.fit) {
      setFrameScrollRequest((request) => request + 1);
    }
    setDraft(d => ({ ...d, frame, fit: false }));
  };

  const toggleFit = () => {
    setDraft(d => ({ ...d, fit: !d.fit }));
  };

  const adjustZoom = (change: number) => {
    if (draft.fit) return;
    setDraft(d => ({
      ...d,
      zoom: clamp(Number((d.zoom + change).toFixed(2)), MIN_ZOOM, MAX_ZOOM),
    }));
  };

  // Pointer drag
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEditing || draft.fit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDragging.current = true;
    dragAnchor.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      posX: draft.x,
      posY: draft.y,
    };
  }, [isEditing, draft.fit, draft.x, draft.y]);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEditing || draft.fit || !isDragging.current || !dragAnchor.current) return;
    const container = containerRef.current;
    if (!container) return;
    // Capture ref values before entering the async state updater
    const anchor = dragAnchor.current;
    const photoBox =
      container.querySelector<HTMLElement>("[data-cover-frame]") ??
      container;
    const { width, height } = photoBox.getBoundingClientRect();
    const dx = e.clientX - anchor.clientX;
    const dy = e.clientY - anchor.clientY;
    // Scale each axis against the visible photo box so portrait and landscape
    // covers respond consistently to the same pointer movement.
    const sensX = 100 / Math.max(width, 1) / Math.max(draft.zoom, 1);
    const sensY = 100 / Math.max(height, 1) / Math.max(draft.zoom, 1);
    setDraft(d => ({
      ...d,
      x: clamp(anchor.posX - dx * sensX, 0, 100),
      y: clamp(anchor.posY - dy * sensY, 0, 100),
    }));
  }, [isEditing, draft.fit, draft.zoom]);

  const onPointerUp = useCallback(() => {
    isDragging.current = false;
    dragAnchor.current = null;
  }, []);

  // Escape to cancel
  useEffect(() => {
    if (!isEditing) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") cancel(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isEditing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!coverPhoto) return null;

  const current = isEditing ? draft : pos;
  const isPortraitFrame = (current.frame ?? "landscape") === "portrait";

  return (
    <div className="w-full">
      <div
        data-testid="cover-photo-hero"
        style={
          isPortraitFrame
            ? { width: "min(100%, 56.25dvh, 525px)", marginInline: "auto" }
            : undefined
        }
        className={[
          "relative w-full rounded-xl overflow-hidden bg-black shadow-sm",
          isPortraitFrame ? "aspect-[3/4]" : "aspect-[4/3]",
        ].join(" ")}
      >
        {/* Photo layer */}
        <div
          ref={containerRef}
          className={[
            "absolute inset-0 select-none",
            isEditing && !draft.fit ? "touch-none cursor-grab active:cursor-grabbing" : "",
          ].join(" ")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <CoverImage
            src={coverPhoto.photoUrl}
            alt="Cover photo"
            position={current}
            className="pointer-events-none select-none"
            style={{ transition: isEditing ? "none" : "transform 0.4s ease, object-position 0.4s ease" }}
          />
        </div>

        {!isEditing && (
          <div
            className="absolute inset-0 pointer-events-none transition-colors duration-300"
            style={{
              background: "linear-gradient(to top, rgba(0,0,0,0.35) 0%, transparent 50%)",
            }}
          />
        )}

        {/* Drag hint badge */}
        {isEditing && !draft.fit && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none z-10">
            <span className="bg-black/65 backdrop-blur-sm text-white text-xs font-medium rounded-full px-3 py-1 shadow">
              Drag to reposition
            </span>
          </div>
        )}

        {!isEditing && (
          <div className="absolute bottom-0 left-0 right-0 z-10 p-3">
            <div className="flex justify-end">
              <button
                onClick={startEdit}
                className="flex items-center gap-1.5 text-xs bg-black/65 backdrop-blur-sm text-white rounded-lg px-2.5 py-1.5 hover:bg-black/80 transition-colors font-medium shadow"
              >
                <Move className="w-3.5 h-3.5" />
                Reposition
              </button>
            </div>
          </div>
        )}
      </div>

      {isEditing && (
        <div
          ref={controlsRef}
          data-testid="cover-position-controls"
          className="mt-3 space-y-2.5 rounded-xl border border-border/60 bg-card p-3 text-foreground shadow-sm sm:p-4"
        >
            {saveError && (
              <p role="alert" data-testid="error-cover-position-save" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {saveError}
              </p>
            )}
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Cover display">
              <button
                type="button"
                aria-pressed={draft.frame === "portrait" && !draft.fit}
                data-testid="button-cover-portrait"
                onClick={() => selectFrame("portrait")}
                className={[
                  "min-w-0 rounded-lg px-2 py-2 text-[11px] font-medium leading-tight transition-colors",
                  draft.frame === "portrait" && !draft.fit
                    ? "bg-primary text-primary-foreground shadow"
                    : "bg-muted text-foreground hover:bg-muted/80",
                ].join(" ")}
              >
                Portrait
              </button>
              <button
                type="button"
                aria-pressed={draft.frame === "landscape" && !draft.fit}
                data-testid="button-cover-landscape"
                onClick={() => selectFrame("landscape")}
                className={[
                  "min-w-0 rounded-lg px-2 py-2 text-[11px] font-medium leading-tight transition-colors",
                  draft.frame === "landscape" && !draft.fit
                    ? "bg-primary text-primary-foreground shadow"
                    : "bg-muted text-foreground hover:bg-muted/80",
                ].join(" ")}
              >
                Landscape
              </button>
              <button
                type="button"
                aria-pressed={draft.fit}
                data-testid="button-cover-fit"
                onClick={toggleFit}
                className={[
                  "min-w-0 rounded-lg px-2 py-2 text-[11px] font-medium leading-tight transition-colors",
                  draft.fit
                    ? "bg-primary text-primary-foreground shadow"
                    : "bg-muted text-foreground hover:bg-muted/80",
                ].join(" ")}
              >
                Fit whole photo
              </button>
            </div>
            {/* Zoom row */}
            <div className="flex items-center gap-2 rounded-xl bg-muted/70 px-3 py-2">
              <button
                type="button"
                aria-label="Zoom out"
                data-testid="button-zoom-out"
                disabled={draft.fit || draft.zoom <= MIN_ZOOM}
                onClick={() => adjustZoom(-0.25)}
                className="shrink-0 text-foreground disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <Slider
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.05}
                value={[draft.zoom]}
                disabled={draft.fit}
                onValueChange={([v]) => {
                  if (!draft.fit) setDraft(d => ({ ...d, zoom: v }));
                }}
                data-testid="slider-cover-zoom"
                className="flex-1"
              />
              <button
                type="button"
                aria-label="Zoom in"
                data-testid="button-zoom-in"
                disabled={draft.fit || draft.zoom >= MAX_ZOOM}
                onClick={() => adjustZoom(0.25)}
                className="shrink-0 text-foreground disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span
                data-testid="text-cover-zoom"
                className="w-9 text-right font-mono text-xs text-muted-foreground tabular-nums"
              >
                {Math.round(draft.zoom * 100)}%
              </span>
            </div>

            {/* Presets + actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset({ y: 75 })}
                disabled={draft.fit}
                className="text-xs bg-muted text-foreground rounded-lg px-2.5 py-1.5 hover:bg-muted/80 transition-colors font-medium disabled:cursor-not-allowed disabled:opacity-40"
                title="Focus on Nebari"
              >
                🌿 Nebari
              </button>
              <button
                type="button"
                onClick={() => applyPreset({ y: 25 })}
                disabled={draft.fit}
                className="text-xs bg-muted text-foreground rounded-lg px-2.5 py-1.5 hover:bg-muted/80 transition-colors font-medium disabled:cursor-not-allowed disabled:opacity-40"
                title="Focus on Apex"
              >
                ☁️ Apex
              </button>
              <button
                type="button"
                onClick={() => applyPreset({ zoom: 1, x: 50, y: 50, fit: false })}
                className="text-xs bg-muted text-foreground rounded-lg px-2.5 py-1.5 hover:bg-muted/80 transition-colors font-medium"
                data-testid="button-reset-cover-position"
                title="Reset cover position"
              >
                Reset
              </button>

              <div className="flex w-full items-center justify-end gap-1.5 sm:ml-auto sm:w-auto">
                <button
                  onClick={cancel}
                  className="flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
                <button
                  onClick={save}
                  disabled={updateTree.isPending}
                  className="flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save Position
                </button>
              </div>
            </div>
        </div>
      )}
    </div>
  );
}

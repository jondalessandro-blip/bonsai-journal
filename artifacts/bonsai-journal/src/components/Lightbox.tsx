import { useEffect, useRef, useState } from "react";
import {
  X,
  ZoomIn,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Loader2,
} from "lucide-react";
import {
  TransformWrapper,
  TransformComponent,
  type ReactZoomPanPinchRef,
} from "react-zoom-pan-pinch";
import { isStandaloneDisplayMode, useCloseWarning } from "@/hooks/use-close-warning";

interface LightboxProps {
  src: string;
  alt?: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  note?: string | null;
  onSaveNote?: (note: string) => Promise<void>;
  isSavingNote?: boolean;
}

export function Lightbox({
  src,
  alt,
  onClose,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  note,
  onSaveNote,
  isSavingNote = false,
}: LightboxProps) {
  const [savedNote, setSavedNote] = useState(note ?? null);
  const [noteDraft, setNoteDraft] = useState(note ?? "");
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const transitionInProgress = useRef(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const photoAreaRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const wasDragged = useRef(false);
  const zoomedRef = useRef(false);
  const previousTap = useRef<{ x: number; y: number; time: number } | null>(null);
  const editingRef = useRef(isEditingNote);
  const swipeStart = useRef<{
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    canSwipe: boolean;
    cancelled: boolean;
    moved: boolean;
    pinched: boolean;
  } | null>(null);
  const suppressTouchClick = useRef(false);
  const suppressTouchClickTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isBusy = isSavingNote || isSubmittingNote;

  useCloseWarning(isStandaloneDisplayMode());

  const toggleZoomAt = (screenX: number, screenY: number) => {
    const transform = transformRef.current;
    const photoArea = photoAreaRef.current;
    if (!transform || !photoArea) return;

    if (transform.state.scale > 1.01) {
      transform.resetTransform(200);
      return;
    }

    const bounds = photoArea.getBoundingClientRect();
    const pointX = screenX - bounds.left;
    const pointY = screenY - bounds.top;
    const { scale, positionX, positionY } = transform.state;
    const nextScale = 2.5;
    const scaleRatio = nextScale / scale;
    const nextX = pointX - (pointX - positionX) * scaleRatio;
    const nextY = pointY - (pointY - positionY) * scaleRatio;
    transform.setTransform(nextX, nextY, nextScale, 200);
  };
  const toggleZoomAtRef = useRef(toggleZoomAt);
  toggleZoomAtRef.current = toggleZoomAt;

  const cancelNoteEdit = () => {
    if (isBusy) return;
    setNoteDraft(savedNote ?? "");
    setNoteError(null);
    setIsEditingNote(false);
  };

  const beginNoteEdit = () => {
    if (isBusy) return;
    setNoteDraft(savedNote ?? "");
    setNoteError(null);
    setIsEditingNote(true);
  };

  const saveNoteEdit = async (): Promise<boolean> => {
    if (!onSaveNote) return true;
    if (noteDraft === (savedNote ?? "")) {
      setNoteError(null);
      setIsEditingNote(false);
      return true;
    }

    setIsSubmittingNote(true);
    setNoteError(null);
    try {
      const value = noteDraft.trim() ? noteDraft : "";
      await onSaveNote(value);
      setSavedNote(value || null);
      setNoteDraft(value);
      setIsEditingNote(false);
      return true;
    } catch {
      setNoteError("Couldn’t save the note. Your text is still here; try again.");
      return false;
    } finally {
      setIsSubmittingNote(false);
    }
  };

  const runAfterSaving = async (action: () => void) => {
    if (transitionInProgress.current || isBusy) return;

    if (!isEditingNote || noteDraft === (savedNote ?? "")) {
      setIsEditingNote(false);
      action();
      return;
    }

    transitionInProgress.current = true;
    try {
      if (await saveNoteEdit()) action();
    } finally {
      transitionInProgress.current = false;
    }
  };
  const runAfterSavingRef = useRef(runAfterSaving);
  runAfterSavingRef.current = runAfterSaving;
  editingRef.current = isEditingNote;

  useEffect(() => {
    zoomedRef.current = false;
    setIsZoomed(false);
    swipeStart.current = null;
    previousTap.current = null;
  }, [src]);

  useEffect(() => {
    const lightbox = lightboxRef.current;
    if (!lightbox) return;

    const suppressClick = () => {
      suppressTouchClick.current = true;
      if (suppressTouchClickTimeout.current) {
        clearTimeout(suppressTouchClickTimeout.current);
      }
      suppressTouchClickTimeout.current = setTimeout(() => {
        suppressTouchClick.current = false;
        suppressTouchClickTimeout.current = null;
        wasDragged.current = false;
      }, 750);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        if (swipeStart.current) {
          swipeStart.current.cancelled = true;
          swipeStart.current.moved = true;
          swipeStart.current.pinched = true;
        }
        previousTap.current = null;
        return;
      }
      if (swipeStart.current) return;

      const target = event.target;
      const photoArea = photoAreaRef.current;
      if (
        !target ||
        !(target instanceof Node) ||
        !photoArea?.contains(target) ||
        (target instanceof Element && target.closest("button, [aria-label='Photo note']")) ||
        editingRef.current
      ) {
        return;
      }

      const touch = event.touches[0];
      if (!touch) return;
      const canSwipe = !zoomedRef.current;
      swipeStart.current = {
        x: touch.clientX,
        y: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
        canSwipe,
        cancelled: !canSwipe,
        moved: false,
        pinched: false,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      const start = swipeStart.current;
      if (!start) return;
      if (event.touches.length > 1) {
        start.cancelled = true;
        start.moved = true;
        start.pinched = true;
        previousTap.current = null;
        return;
      }
      const touch = event.touches[0];
      if (!touch) {
        start.cancelled = true;
        return;
      }
      start.lastX = touch.clientX;
      start.lastY = touch.clientY;
      if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 5) {
        start.moved = true;
        wasDragged.current = true;
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      const start = swipeStart.current;
      if (!start) return;
      if (event.touches.length > 0) {
        start.cancelled = true;
        start.moved = true;
        return;
      }

      swipeStart.current = null;
      const touch = event.changedTouches[0];
      const endX = touch?.clientX ?? start.lastX;
      const endY = touch?.clientY ?? start.lastY;
      const deltaX = endX - start.x;
      const deltaY = endY - start.y;
      const moved = start.moved || Math.hypot(deltaX, deltaY) > 5;
      if (moved) suppressClick();

      if (!moved && !start.pinched && !editingRef.current) {
        const time = Date.now();
        const priorTap = previousTap.current;
        if (
          priorTap &&
          time - priorTap.time <= 350 &&
          Math.hypot(endX - priorTap.x, endY - priorTap.y) <= 30
        ) {
          previousTap.current = null;
          event.preventDefault();
          toggleZoomAtRef.current(endX, endY);
        } else {
          previousTap.current = { x: endX, y: endY, time };
        }
      } else {
        previousTap.current = null;
      }

      if (
        !start.canSwipe ||
        start.cancelled ||
        editingRef.current ||
        Math.abs(deltaX) < 50 ||
        Math.abs(deltaX) < 1.5 * Math.abs(deltaY)
      ) {
        return;
      }

      if (deltaX < 0 && hasNext) {
        void runAfterSavingRef.current(onNext);
      } else if (deltaX > 0 && hasPrev) {
        void runAfterSavingRef.current(onPrev);
      }
    };

    const onTouchCancel = () => {
      const start = swipeStart.current;
      if (start) {
        start.cancelled = true;
        start.moved = true;
        swipeStart.current = null;
        previousTap.current = null;
        suppressClick();
      }
    };

    lightbox.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    lightbox.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });
    lightbox.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
    lightbox.addEventListener("touchcancel", onTouchCancel, { capture: true, passive: true });

    return () => {
      lightbox.removeEventListener("touchstart", onTouchStart, true);
      lightbox.removeEventListener("touchmove", onTouchMove, true);
      lightbox.removeEventListener("touchend", onTouchEnd, true);
      lightbox.removeEventListener("touchcancel", onTouchCancel, true);
      if (suppressTouchClickTimeout.current) {
        clearTimeout(suppressTouchClickTimeout.current);
        suppressTouchClickTimeout.current = null;
      }
    };
  }, [hasNext, hasPrev, onNext, onPrev]);

  // Keep Escape and arrow keys available to the textarea while editing.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isEditingNote) {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cancelNoteEdit();
        }
        return;
      }
      if (e.key === "Escape") void runAfterSaving(onClose);
      if (e.key === "ArrowLeft" && hasPrev) void runAfterSaving(onPrev);
      if (e.key === "ArrowRight" && hasNext) void runAfterSaving(onNext);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [hasNext, hasPrev, isEditingNote, onClose, onNext, onPrev, onSaveNote, noteDraft, savedNote, isBusy]);

  const notePanel = onSaveNote ? (
    <section
      aria-label="Photo note"
      className="absolute bottom-4 left-16 right-16 z-20 max-h-[45dvh] overflow-y-auto rounded-xl border border-white/15 bg-black/75 px-3 py-2.5 text-white shadow-xl backdrop-blur-md sm:left-24 sm:right-24 sm:px-4 sm:py-3"
      onClick={(e) => e.stopPropagation()}
    >
      {isEditingNote ? (
        <div className="space-y-2">
          <textarea
            aria-label="Photo note"
            value={noteDraft}
            maxLength={500}
            rows={3}
            onChange={(e) => setNoteDraft(e.target.value)}
            disabled={isBusy}
            className="block max-h-[24dvh] min-h-16 w-full resize-y rounded-md border border-white/20 bg-black/35 px-2.5 py-2 text-sm leading-relaxed text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/60 disabled:opacity-70"
            placeholder="Add a note about this photo…"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs tabular-nums text-white/65" aria-live="polite">
              {noteDraft.length}/500
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelNoteEdit}
                disabled={isBusy}
                className="rounded-md px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/10 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveNoteEdit()}
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-white/90 disabled:opacity-65"
              >
                {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isBusy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
          {noteError && (
            <p role="alert" className="text-xs text-red-200">
              {noteError}
            </p>
          )}
        </div>
      ) : savedNote ? (
        <div className="flex items-start gap-2.5">
          <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-white">
            {savedNote}
          </p>
          <button
            type="button"
            onClick={beginNoteEdit}
            disabled={isBusy}
            aria-label="Edit note"
            title="Edit note"
            className="shrink-0 rounded-md p-1.5 text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={beginNoteEdit}
          disabled={isBusy}
          className="flex w-full items-center gap-2 text-left text-sm text-white/75 transition-colors hover:text-white disabled:opacity-50"
        >
          <Pencil className="h-3.5 w-3.5" />
          Add a note
        </button>
      )}
    </section>
  ) : null;

  return (
    <div
      ref={lightboxRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={() => void runAfterSaving(onClose)}
    >
      {/* Close button — stopPropagation so it doesn't also fire the backdrop close */}
      <button
        className="absolute top-4 right-4 z-10 inline-flex items-center gap-2 rounded-full border border-white/60 bg-black/90 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-black"
        onClick={(e) => { e.stopPropagation(); void runAfterSaving(onClose); }}
        aria-label="Close"
      >
        <X className="w-6 h-6" />
        <span>Close</span>
      </button>

      <button
        className="fixed left-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white transition-colors hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-black/50"
        onClick={(e) => {
          e.stopPropagation();
          void runAfterSaving(onPrev);
        }}
        disabled={!hasPrev}
        aria-label="Previous photo"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      <button
        className="fixed right-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white transition-colors hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-black/50"
        onClick={(e) => {
          e.stopPropagation();
          void runAfterSaving(onNext);
        }}
        disabled={!hasNext}
        aria-label="Next photo"
      >
        <ChevronRight className="w-6 h-6" />
      </button>

      {/*
       * Zoom/pan wrapper.
       * - The image element fills the viewport, including its contain gutters.
       *   Hit-test the actual photo bounds to preserve backdrop dismissal.
       * - A pan must not dismiss the viewer when it ends outside the photo.
       * - key={src} resets transform state whenever the photo changes.
       */}
      <div
        ref={photoAreaRef}
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          pointerStart.current = { x: e.clientX, y: e.clientY };
          wasDragged.current = false;
        }}
        onPointerMove={(e) => {
          if (pointerStart.current && e.buttons !== 0) {
            if (Math.hypot(e.clientX - pointerStart.current.x, e.clientY - pointerStart.current.y) > 5) {
              wasDragged.current = true;
            }
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressTouchClick.current) {
            suppressTouchClick.current = false;
            wasDragged.current = false;
            if (suppressTouchClickTimeout.current) {
              clearTimeout(suppressTouchClickTimeout.current);
              suppressTouchClickTimeout.current = null;
            }
            e.preventDefault();
            return;
          }
          if (wasDragged.current) return;
          const image = imageRef.current;
          if (!image?.naturalWidth || !image.naturalHeight) return;
          // getBoundingClientRect includes the current zoom and pan transform.
          const rect = image.getBoundingClientRect();
          const fit = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
          const width = image.naturalWidth * fit;
          const height = image.naturalHeight * fit;
          const left = rect.left + (rect.width - width) / 2;
          const top = rect.top + (rect.height - height) / 2;
          if (e.clientX < left || e.clientX > left + width || e.clientY < top || e.clientY > top + height) {
            void runAfterSaving(onClose);
          }
        }}
        onDoubleClick={(event) => {
          event.stopPropagation();
          if (
            wasDragged.current ||
            (event.target instanceof Element && event.target.closest("button"))
          ) {
            return;
          }
          toggleZoomAt(event.clientX, event.clientY);
        }}
      >
        <TransformWrapper
          key={src}
          initialScale={1}
          minScale={0.5}
          maxScale={8}
          ref={(ref) => { transformRef.current = ref; }}
          doubleClick={{ disabled: true }}
          wheel={{ step: 0.1 }}
          centerOnInit
          panning={{ disabled: !isZoomed }}
          onTransform={(_, state) => {
            const isZoomed = state.scale > 1.01;
            if (zoomedRef.current !== isZoomed) {
              zoomedRef.current = isZoomed;
              setIsZoomed(isZoomed);
            }
          }}
        >
          {({ zoomIn, zoomOut }) => (
            <>
              {/*
               * Desktop +/- controls.
               * Hidden on small screens (mobile uses pinch gestures).
               * Absolutely positioned relative to the fixed backdrop so they
               * always appear at the bottom-centre of the viewport regardless
               * of image size.
               * stopPropagation so these buttons don't trigger the backdrop
               * close handler either (they sit inside the stop-prop div via
               * the DOM tree, but explicit stops are a cleaner guard).
               */}
              <div className={`absolute ${onSaveNote ? "top-4" : "bottom-6"} left-1/2 -translate-x-1/2 z-10 hidden sm:flex items-center gap-2`}>
                <button
                  className="rounded-full bg-black/50 p-2.5 text-white hover:bg-black/70 transition-colors"
                  onClick={(e) => { e.stopPropagation(); zoomOut(); }}
                  aria-label="Zoom out"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <button
                  className="rounded-full bg-black/50 p-2.5 text-white hover:bg-black/70 transition-colors"
                  onClick={(e) => { e.stopPropagation(); zoomIn(); }}
                  aria-label="Zoom in"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              <TransformComponent
                wrapperClass="flex items-center justify-center"
                wrapperStyle={{ width: "100vw", height: "100dvh" }}
                contentStyle={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <img
                  ref={imageRef}
                  src={src}
                  alt={alt ?? "Photo"}
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                  className="select-none"
                  draggable={false}
                />
              </TransformComponent>
            </>
          )}
        </TransformWrapper>
      </div>
      {notePanel}
    </div>
  );
}

/** Small overlay hint shown on hover over a photo thumbnail */
export function PhotoZoomHint() {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/30 transition-colors duration-200 cursor-zoom-in group">
      <ZoomIn className="w-8 h-8 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 drop-shadow-lg" />
    </div>
  );
}

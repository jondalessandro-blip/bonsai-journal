import { useRef, useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format, parseISO, isValid } from "date-fns";
import {
  ImagePlus,
  Loader2,
  Pencil,
  Star,
  Trash2,
  Check,
  X as XIcon,
  StickyNote,
} from "lucide-react";
import {
  useListTreePhotos,
  useCreateTreePhoto,
  useUpdateTreePhoto,
  useDeleteTreePhoto,
  useUpdateTree,
} from "@workspace/api-client-react";
import type { TreePhoto } from "@workspace/api-client-react";
import { usePhotoUpload } from "@/hooks/use-photo-upload";
import type { CoverPosition } from "@/lib/coverPosition";
import { readCoverFrame, type CoverFrame } from "@/lib/coverFrame";
import { Lightbox } from "@/components/Lightbox";
import { Button } from "@/components/ui/button";
import { useNavigationGuard } from "@/hooks/use-navigation-guard";
import { UnsavedChangesDialog } from "@/components/UnsavedChangesDialog";

interface Props {
  treeId: string;
  treePhotoUrl?: string | null;
}

function coverPositionForFrame(frame: CoverFrame): CoverPosition {
  return { x: 50, y: 50, zoom: 1, frame, fit: false };
}

export function ProgressionGallery({ treeId, treePhotoUrl }: Props) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverSelectionRequest = useRef(0);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDate, setEditingDate] = useState("");
  const [dateError, setDateError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Navigation guard — fires when user navigates away with an unsaved date edit
  type GuardState = { resume: () => void };
  const [guardState, setGuardState] = useState<GuardState | null>(null);

  // Resume callback deferred until after the render where editingId → null.
  // This ensures whenRef.current is false before resume() triggers pushState,
  // preventing the guard from re-intercepting its own navigation.
  const pendingResumeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (editingId === null && pendingResumeRef.current) {
      const resume = pendingResumeRef.current;
      pendingResumeRef.current = null;
      resume();
    }
  }, [editingId]);

  useNavigationGuard(editingId !== null, (_path, resume) => {
    setGuardState({ resume });
  });

  const queryKey = ["/api/trees", treeId, "photos"];

  const { data: photos = [], isLoading } = useListTreePhotos(treeId, {
    query: { queryKey, enabled: !!treeId },
  });

  const createPhoto = useCreateTreePhoto();
  const updatePhoto = useUpdateTreePhoto();
  const deletePhoto = useDeleteTreePhoto();
  const updateTree = useUpdateTree();
  const { uploadPhoto, isUploading, progress, error: uploadError } = usePhotoUpload();

  // Invalidate the photo list (so CoverPhotoHero picks up the new image)
  // AND the trees list (so collection cards refresh their thumbnail).
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ["/api/trees"] });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const result = await uploadPhoto(file);
    if (result) {
      const today = format(new Date(), "yyyy-MM-dd");

      // Save to progression gallery history
      createPhoto.mutate(
        {
          id: treeId,
          data: {
            photoUrl: result.serveUrl,
            ...(result.thumbUrl ? { photoThumb: result.thumbUrl } : {}),
            takenAt: today,
          },
        },
        { onSuccess: invalidate },
      );

      const requestId = ++coverSelectionRequest.current;
      const frame = await readCoverFrame(result.serveUrl);
      if (requestId !== coverSelectionRequest.current) return;

      // Auto-promote to cover: new upload immediately becomes the top-of-record
      // hero AND the collection gallery thumbnail — no manual "Save Position" needed.
      const defaultCoverPosition = coverPositionForFrame(frame);
      updateTree.mutate(
        {
          id: treeId,
          data: {
            photoUrl: result.serveUrl,
            coverThumb: result.thumbUrl ?? null,
            coverPosition: defaultCoverPosition,
          },
        },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/trees", treeId] });
          },
        },
      );
    }
  };

  const startEdit = (photo: TreePhoto) => {
    setEditingId(photo.id);
    setEditingDate(photo.takenAt);
    setDateError(null);
  };

  const saveEdit = (resumeAfterSave?: () => void) => {
    if (!editingId) return;
    if (!editingDate) {
      setDateError("Date is required");
      return;
    }
    const parsed = parseISO(editingDate);
    if (!isValid(parsed)) {
      setDateError("Please enter a valid date");
      return;
    }
    setDateError(null);
    // Store resume before mutating — useEffect fires it after editingId → null,
    // by which point whenRef.current is false and the guard won't re-intercept.
    if (resumeAfterSave) pendingResumeRef.current = resumeAfterSave;
    updatePhoto.mutate(
      { id: treeId, photoId: editingId, data: { takenAt: editingDate } },
      {
        onSuccess: () => {
          invalidate();
          setEditingId(null); // triggers the useEffect above on next render
        },
      },
    );
  };

  const savePhotoNote = async (photoId: string, note: string) => {
    await updatePhoto.mutateAsync({
      id: treeId,
      photoId,
      data: { note: note.trim() ? note : null },
    });
    invalidate();
  };

  const handleDelete = (photoId: string) => {
    deletePhoto.mutate(
      { id: treeId, photoId },
      {
        onSuccess: () => {
          invalidate();
          setConfirmDeleteId(null);
          // Close lightbox if the deleted photo was open
          setLightboxIndex(null);
        },
      },
    );
  };

  const handleSetCover = async (photo: TreePhoto) => {
    const requestId = ++coverSelectionRequest.current;
    const frame = await readCoverFrame(photo.photoUrl);
    if (requestId !== coverSelectionRequest.current) return;
    const defaultCoverPosition = coverPositionForFrame(frame);

    updateTree.mutate(
      {
        id: treeId,
        data: {
          photoUrl: photo.photoUrl,
          coverThumb: photo.photoThumb ?? null,
          coverPosition: defaultCoverPosition,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/trees", treeId] });
          queryClient.invalidateQueries({ queryKey: ["/api/trees"] });
        },
      },
    );
  };

  const currentLightboxPhoto =
    lightboxIndex !== null ? photos[lightboxIndex] : null;

  return (
    <section className="space-y-4">
      <UnsavedChangesDialog
        open={guardState !== null}
        onSaveAndLeave={() => {
          const resume = guardState!.resume;
          setGuardState(null);
          saveEdit(resume);
        }}
        onDiscard={() => {
          const resume = guardState!.resume;
          setEditingId(null);
          setGuardState(null);
          resume();
        }}
        onCancel={() => setGuardState(null)}
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-serif">Progression</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || createPhoto.isPending}
        >
          {isUploading || createPhoto.isPending ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <ImagePlus className="w-4 h-4 mr-2" />
          )}
          {isUploading ? `${progress}%` : "Add Photo"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Upload error */}
      {uploadError && (
        <p className="text-sm text-destructive">{uploadError}</p>
      )}

      {/* Upload hint — shown when there are already photos so it doesn't crowd the empty state */}
      {!isLoading && photos.length > 0 && (
        <p className="text-xs text-muted-foreground/60">
          Max 5 MB · auto-compressed to save space
        </p>
      )}

      {/* Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="aspect-[4/3] rounded-lg bg-muted animate-pulse" />
              <div className="h-3 w-20 rounded bg-muted animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && photos.length === 0 && (
        <button
          className="w-full flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border/60 py-14 text-center hover:border-primary/40 hover:bg-muted/30 transition-colors"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
        >
          <ImagePlus className="w-10 h-10 mb-3 text-muted-foreground/40" />
          <p className="text-sm font-medium text-muted-foreground">
            No progression photos yet
          </p>
          <p className="text-xs text-muted-foreground/60 mt-1">
            Tap to document this tree&apos;s journey
          </p>
        </button>
      )}

      {/* Gallery grid */}
      {!isLoading && photos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {photos.map((photo, idx) => (
            <div key={photo.id} className="group relative">
              {/* Tile */}
              <div
                className={[
                  "aspect-[4/3] rounded-lg overflow-hidden border bg-muted cursor-zoom-in relative",
                  treePhotoUrl === photo.photoUrl
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-border/50",
                ].join(" ")}
                onClick={() => {
                  if (confirmDeleteId !== photo.id) setLightboxIndex(idx);
                }}
              >
                <img
                  src={photo.photoUrl}
                  alt={`Progression — ${photo.takenAt}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />

                {treePhotoUrl === photo.photoUrl && (
                  <div
                    className="absolute top-1.5 left-1.5 rounded-full bg-primary text-primary-foreground p-1 shadow"
                    aria-label="Current cover"
                    title="Current cover"
                  >
                    <Star className="w-3 h-3 fill-current" />
                  </div>
                )}

                {photo.note && (
                  <span
                    aria-label="Photo has a note"
                    title="This photo has a note"
                    className="absolute bottom-1.5 left-1.5 inline-flex rounded-full bg-black/65 p-1.5 text-white shadow"
                  >
                    <StickyNote className="h-3.5 w-3.5" />
                  </span>
                )}

                {/* Delete button — always visible on mobile, hover-only on desktop */}
                <div className="absolute top-1.5 right-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:transition-opacity flex gap-1 z-10">
                  {confirmDeleteId === photo.id ? (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(photo.id);
                        }}
                        className="flex items-center gap-1 text-[10px] font-semibold bg-destructive text-destructive-foreground rounded px-2 py-1 shadow"
                      >
                        <Check className="w-3 h-3" />
                        Delete
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(null);
                        }}
                        className="bg-card/90 text-foreground rounded p-1 shadow"
                        aria-label="Cancel"
                      >
                        <XIcon className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleSetCover(photo);
                        }}
                        disabled={updateTree.isPending || treePhotoUrl === photo.photoUrl}
                        className={[
                          "rounded p-1.5 shadow transition-colors disabled:cursor-default disabled:opacity-80",
                          treePhotoUrl === photo.photoUrl
                            ? "bg-primary text-primary-foreground"
                            : "bg-black/60 text-white hover:bg-primary",
                        ].join(" ")}
                        aria-label={
                          treePhotoUrl === photo.photoUrl
                            ? "Current cover"
                            : "Set as cover"
                        }
                        title={
                          treePhotoUrl === photo.photoUrl
                            ? "Current cover"
                            : "Set as cover"
                        }
                      >
                        <Star className="w-3 h-3" fill={treePhotoUrl === photo.photoUrl ? "currentColor" : "none"} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(photo.id);
                        }}
                        className="bg-black/60 text-white rounded p-1.5 hover:bg-destructive transition-colors shadow"
                        aria-label="Delete photo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Date — click to edit */}
              <div className="mt-1.5 px-0.5">
                {editingId === photo.id ? (
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1">
                      <input
                        type="date"
                        value={editingDate}
                        onChange={(e) => {
                          setEditingDate(e.target.value);
                          if (e.target.value) setDateError(null);
                        }}
                        className={`flex-1 min-w-0 text-xs border rounded px-1.5 py-0.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary ${dateError ? "border-destructive" : ""}`}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit();
                          if (e.key === "Escape") { setEditingId(null); setDateError(null); }
                        }}
                      />
                      <button
                        onClick={() => saveEdit()}
                        disabled={updatePhoto.isPending}
                        className="p-1 rounded hover:bg-primary/10 text-primary transition-colors shrink-0"
                        aria-label="Save date"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => { setEditingId(null); setDateError(null); }}
                        className="p-1 rounded hover:bg-muted text-muted-foreground transition-colors shrink-0"
                        aria-label="Cancel"
                      >
                        <XIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {dateError && (
                      <p className="text-[10px] text-destructive leading-none">{dateError}</p>
                    )}
                  </div>
                ) : (
                  <button
                    className="group/date flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors w-full text-left"
                    onClick={() => startEdit(photo)}
                    title="Click to edit date"
                  >
                    <time dateTime={photo.takenAt}>
                      {format(parseISO(photo.takenAt), "MMM d, yyyy")}
                    </time>
                    <Pencil className="w-2.5 h-2.5 opacity-0 group-hover/date:opacity-50 transition-opacity shrink-0" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {currentLightboxPhoto && (
        <Lightbox
          key={currentLightboxPhoto.id}
          src={currentLightboxPhoto.photoUrl}
          alt={`Progression — ${format(parseISO(currentLightboxPhoto.takenAt), "MMM d, yyyy")}`}
          onClose={() => setLightboxIndex(null)}
          onPrev={() => setLightboxIndex((index) => index !== null && index > 0 ? index - 1 : index)}
          onNext={() => setLightboxIndex((index) => index !== null && index < photos.length - 1 ? index + 1 : index)}
          hasPrev={lightboxIndex !== null && lightboxIndex > 0}
          hasNext={lightboxIndex !== null && lightboxIndex < photos.length - 1}
          note={currentLightboxPhoto.note ?? null}
          onSaveNote={(note) => savePhotoNote(currentLightboxPhoto.id, note)}
          isSavingNote={updatePhoto.isPending}
        />
      )}
    </section>
  );
}

import { useGetTree, useGetTreeTimeline, useDeleteTree, useUpdateTree, useUpdateTreeReminder, useCreateTreeLog, useUpdateTreeLog, useDeleteTreeLog, useDeleteTreeReminder, useArchiveTree, useRestoreTree, usePreviewArchiveTrees, useSetTreesDormancyBulk, useUndoTreesDormancy, listTrees, type Tree } from "@workspace/api-client-react";
import { useParams, useLocation, Link, useSearch } from "wouter";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Calendar, Leaf, Scissors, Edit2, Trash2, Archive, Clock, CheckCircle2, Circle, Pencil, Maximize2, X, Check, ScrollText, Activity, Copy, Sprout, ChevronLeft, ChevronRight, Loader2, Snowflake, Sun } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { TreeForm, type TreeFormHandle } from "@/components/TreeForm";
import { LogForm } from "@/components/LogForm";
import { ReminderForm } from "@/components/ReminderForm";
import { ProgressionGallery } from "@/components/ProgressionGallery";
import { CoverPhotoHero } from "@/components/CoverPhotoHero";
import { UnsavedChangesDialog } from "@/components/UnsavedChangesDialog";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import { buildTreePrefill } from "@/pages/NewTreePage";
import { computeNextDueDate } from "@/lib/care-recurrence";
import { isStandaloneDisplayMode, useCloseWarning } from "@/hooks/use-close-warning";
import { coverPositionStorageKey } from "@/lib/coverPosition";

export default function TreeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const searchString = useSearch();

  const params = new URLSearchParams(searchString);
  const idsParam = params.get("ids");
  const getArrayParam = (key: string) => {
    const value = params.get(key);
    return value ? value.split(",") : undefined;
  };
  const requestedDormancy = params.get("dormancy");
  const dormancyFilter: "dormant" | "active" | "all" =
    requestedDormancy === "dormant" || requestedDormancy === "active"
      ? requestedDormancy
      : "all";
  const navFilters = {
    search: params.get("search") ?? undefined,
    climate: getArrayParam("climate"),
    climateExclude: getArrayParam("climateExclude"),
    foliage: getArrayParam("foliage"),
    foliageExclude: getArrayParam("foliageExclude"),
    stage: getArrayParam("stage"),
    stageExclude: getArrayParam("stageExclude"),
    status: getArrayParam("status"),
    statusExclude: getArrayParam("statusExclude"),
    dormancy: dormancyFilter,
    tags: getArrayParam("tags"),
    tagsMode: params.get("tagsMode") === "any" ? ("any" as const) : undefined,
  };

  const { data: navTrees } = useQuery({
    queryKey: ["/api/trees/nav", searchString],
    queryFn: () => listTrees({ ...navFilters, limit: 200 }),
    staleTime: 60_000,
    enabled: !idsParam,
  });

  const navIds = idsParam ? idsParam.split(",") : navTrees?.map((t) => t.id) ?? [];
  const currentNavIndex = id ? navIds.indexOf(id) : -1;
  const prevTreeId = currentNavIndex > 0 ? navIds[currentNavIndex - 1] : null;
  const nextTreeId =
    currentNavIndex >= 0 && currentNavIndex < navIds.length - 1
      ? navIds[currentNavIndex + 1]
      : null;

  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const goToTree = (treeId: string) => {
    setLocation(`/trees/${treeId}${searchString ? `?${searchString}` : ""}`);
  };
  
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isEditFormDirty, setIsEditFormDirty] = useState(false);
  const [showEditGuard, setShowEditGuard] = useState(false);
  const editFormRef = useRef<TreeFormHandle>(null);
  const topNavigationRef = useRef<HTMLDivElement>(null);
  const [showStickyNavigation, setShowStickyNavigation] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [isNotesEditing, setIsNotesEditing] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaveError, setNotesSaveError] = useState<string | null>(null);
  const [showNotesGuard, setShowNotesGuard] = useState(false);
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null);
  const currentTreeIdRef = useRef(id);
  currentTreeIdRef.current = id;
  const [careExpanded, setCareExpanded] = useState(false);
  const [editingLog, setEditingLog] = useState<{ id: string; type: string; date: string; notes?: string | null } | null>(null);
  const [editingReminder, setEditingReminder] = useState<{
    id: string;
    type: string;
    dueDate: string;
    notes?: string | null;
    recurring?: boolean;
    intervalValue?: number | null;
    intervalUnit?: string | null;
    excludedMonths?: number[] | null;
  } | null>(null);
  const [editingStatusDateId, setEditingStatusDateId] = useState<string | null>(null);
  const [editingStatusDateValue, setEditingStatusDateValue] = useState("");
  const [careFilter, setCareFilter] = useState<"all" | "completed" | "planned">("all");

  // Confirmation dialogs — replacing native confirm() to avoid browser "embedded page" prompt
  const [confirmDeleteTree, setConfirmDeleteTree] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isRestoreOpen, setIsRestoreOpen] = useState(false);
  const [archivedDate, setArchivedDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [archiveReason, setArchiveReason] = useState("");
  const [archiveNotes, setArchiveNotes] = useState("");
  const [pendingDeleteLogId, setPendingDeleteLogId] = useState<string | null>(null);
  const [pendingDeleteReminderId, setPendingDeleteReminderId] = useState<string | null>(null);

  // Lock body scroll when any fullscreen panel is open
  useEffect(() => {
    document.body.style.overflow = (notesExpanded || careExpanded) ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [notesExpanded, careExpanded]);

  useEffect(() => {
    if (!id) return;
    try {
      localStorage.removeItem(coverPositionStorageKey(id));
    } catch { /* ignore */ }
  }, [id]);

  const { data: tree, isLoading: isTreeLoading } = useGetTree(id!, {
    query: { enabled: !!id, queryKey: ["/api/trees", id] }
  });

  const { data: timeline } = useGetTreeTimeline(id!, {
    query: { enabled: !!id, queryKey: ["/api/trees", id, "timeline"] }
  });

  useCloseWarning(
    isStandaloneDisplayMode() &&
      ((notesExpanded && Boolean(tree?.notes)) || careExpanded),
  );

  useEffect(() => {
    const topNavigation = topNavigationRef.current;
    if (!topNavigation) return;

    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyNavigation(!entry.isIntersecting),
      { rootMargin: "-64px 0px 0px 0px" },
    );
    observer.observe(topNavigation);
    return () => observer.disconnect();
  }, [tree?.id]);

  const filteredTimeline = (() => {
    const filtered = (timeline ?? []).filter((event) => {
      if (careFilter === "all") return true;
      if (careFilter === "planned") return event.kind === "reminder" && !event.completed;
      return event.kind === "log" || (event.kind === "reminder" && event.completed);
    });
    // Completed events shown newest-first; all/planned keep oldest-first
    return careFilter === "completed" ? [...filtered].reverse() : filtered;
  })();

  const deleteTree = useDeleteTree();
  const updateReminder = useUpdateTreeReminder();
  const createLog = useCreateTreeLog();
  const updateLog = useUpdateTreeLog();
  const deleteLog = useDeleteTreeLog();
  const deleteReminder = useDeleteTreeReminder();
  const updateNotes = useUpdateTree();
  const setTreeDormancy = useSetTreesDormancyBulk();
  const undoTreeDormancy = useUndoTreesDormancy();
  const archiveTree = useArchiveTree();
  const restoreTree = useRestoreTree();
  const previewArchive = usePreviewArchiveTrees();

  useEffect(() => {
    setIsArchiveOpen(false);
    setIsRestoreOpen(false);
  }, [id]);

  // A closed overlay or a different tree must never inherit an old draft.
  useEffect(() => {
    setNotesExpanded(false);
    setIsNotesEditing(false);
    setNotesDraft("");
    setNotesSaveError(null);
    setShowNotesGuard(false);
  }, [id]);

  useEffect(() => {
    if (notesExpanded) return;
    setIsNotesEditing(false);
    setNotesDraft("");
    setNotesSaveError(null);
    setShowNotesGuard(false);
  }, [notesExpanded]);

  useEffect(() => {
    if (notesExpanded && isNotesEditing) notesTextareaRef.current?.focus();
  }, [notesExpanded, isNotesEditing]);

  useEffect(() => {
    if (!notesExpanded && !careExpanded) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || showNotesGuard) return;
      if (notesExpanded && isNotesEditing) {
        e.preventDefault();
        if (updateNotes.isPending) return;
        setIsNotesEditing(false);
        setNotesDraft("");
        setNotesSaveError(null);
        return;
      }
      setNotesExpanded(false);
      setCareExpanded(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [notesExpanded, careExpanded, isNotesEditing, showNotesGuard, updateNotes.isPending]);

  if (isTreeLoading) return <div className="p-8 animate-pulse text-center">Loading...</div>;
  if (!tree) return <div className="p-8 text-center">Tree not found.</div>;

  const startNotesEditing = () => {
    setNotesDraft(tree.notes ?? "");
    setNotesSaveError(null);
    setIsNotesEditing(true);
  };

  const cancelNotesEditing = () => {
    if (updateNotes.isPending) return;
    setIsNotesEditing(false);
    setNotesDraft("");
    setNotesSaveError(null);
  };

  const closeNotes = () => {
    if (updateNotes.isPending) return;
    if (isNotesEditing && notesDraft !== (tree.notes ?? "")) {
      setShowNotesGuard(true);
    } else {
      setNotesExpanded(false);
    }
  };

  const saveNotes = (closeAfterSave = false) => {
    if (updateNotes.isPending) return;
    const treeId = tree.id;
    const notes = notesDraft;
    setNotesSaveError(null);
    setShowNotesGuard(false);

    updateNotes.mutate(
      { id: treeId, data: { notes } },
      {
        onSuccess: () => {
          // Refresh both notes views immediately, then reconcile with the server.
          queryClient.setQueryData<Tree>(["/api/trees", treeId], (current) =>
            current ? { ...current, notes } : current,
          );
          queryClient.invalidateQueries({ queryKey: ["/api/trees", treeId] });
          queryClient.invalidateQueries({ queryKey: ["/api/trees"] });
          queryClient.invalidateQueries({ queryKey: ["/api/trees", treeId, "timeline"] });

          if (currentTreeIdRef.current !== treeId) return;
          setIsNotesEditing(false);
          setNotesDraft("");
          setNotesSaveError(null);
          if (closeAfterSave || notes === "") setNotesExpanded(false);
        },
        onError: () => {
          if (currentTreeIdRef.current !== treeId) return;
          setNotesSaveError("Could not save notes. Your text is still here. Please try again.");
        },
      },
    );
  };

  const handleDelete = () => setConfirmDeleteTree(true);

  const invalidateDormancyQueries = (treeId: string) => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["/api/trees"] }),
    queryClient.invalidateQueries({ queryKey: ["/api/trees", treeId] }),
    queryClient.invalidateQueries({ queryKey: ["/api/trees", treeId, "timeline"] }),
  ]);

  const changeTreeDormancy = () => {
    const treeId = tree.id;
    const dormant = !tree.isDormant;
    setTreeDormancy.mutate(
      { data: { treeIds: [treeId], dormant } },
      {
        onSuccess: async (result) => {
          await invalidateDormancyQueries(treeId);
          if (result.undoItems.length === 0) return;
          toast({
            title: dormant ? "Dormancy started." : "Dormancy ended.",
            duration: 6000,
            action: (
              <ToastAction
                altText="Undo dormancy change"
                onClick={() => {
                  undoTreeDormancy.mutate(
                    { data: { items: result.undoItems } },
                    {
                      onSuccess: () => invalidateDormancyQueries(treeId),
                      onError: () => {
                        toast({
                          title: "Could not undo dormancy change.",
                          description: "The tree may have changed since this action.",
                          variant: "destructive",
                        });
                      },
                    },
                  );
                }}
              >
                Undo
              </ToastAction>
            ),
          });
        },
        onError: () => {
          toast({
            title: "Could not update dormancy.",
            description: "Please try again.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const invalidateArchiveQueries = (treeId: string) => {
    for (const queryKey of [
      ["/api/trees"],
      ["/api/trees", treeId],
      ["/api/trees", treeId, "timeline"],
      ["/api/trees", treeId, "reminders"],
      ["/api/trees", treeId, "logs"],
      ["/api/reminders/upcoming"],
      ["/api/collection/stats"],
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  const openArchive = () => {
    setArchivedDate(format(new Date(), "yyyy-MM-dd"));
    setArchiveReason("");
    setArchiveNotes("");
    archiveTree.reset();
    previewArchive.reset();
    setIsArchiveOpen(true);
    previewArchive.mutate({ data: { treeIds: [tree.id] } });
  };

  const confirmArchive = () => {
    if (!archivedDate || !previewArchive.isSuccess || archiveTree.isPending) return;
    const treeId = tree.id;
    archiveTree.mutate({
      id: treeId,
      data: {
        archivedDate,
        ...(archiveReason ? { archiveReason } : {}),
        ...(archiveNotes.trim() ? { archiveNotes: archiveNotes.trim() } : {}),
      },
    }, {
      onSuccess: ({ tree: archivedTree }) => {
        queryClient.setQueryData<Tree>(["/api/trees", treeId], archivedTree);
        invalidateArchiveQueries(treeId);
        if (currentTreeIdRef.current === treeId) setIsArchiveOpen(false);
      },
    });
  };

  const confirmRestore = () => {
    if (restoreTree.isPending) return;
    const treeId = tree.id;
    restoreTree.mutate({ id: treeId }, {
      onSuccess: (restoredTree) => {
        queryClient.setQueryData<Tree>(["/api/trees", treeId], restoredTree);
        invalidateArchiveQueries(treeId);
        if (currentTreeIdRef.current === treeId) setIsRestoreOpen(false);
      },
    });
  };

  const handlePlantAnother = () => {
    setLocation("/trees/new");
  };

  const handleDuplicate = () => {
    sessionStorage.setItem("bonsai:clonePrefill", JSON.stringify(buildTreePrefill(tree)));
    setLocation("/trees/new");
  };

  const confirmDoDeleteTree = () => {
    setConfirmDeleteTree(false);
    deleteTree.mutate({ id: tree.id }, {
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: ["/api/trees", tree.id] });
        queryClient.invalidateQueries({ queryKey: ["/api/trees"] });
        queryClient.invalidateQueries({ queryKey: ["/api/reminders/upcoming"] });
        queryClient.invalidateQueries({ queryKey: ["/api/collection/stats"] });
        setLocation("/");
      }
    });
  };

  const handleToggleReminder = (event: {
    id: string;
    type: string;
    date: string;
    notes?: string | null;
    recurring?: boolean | null;
    intervalValue?: number | null;
    intervalUnit?: string | null;
    excludedMonths?: number[] | null;
  }) => {
    const invalidateReminderQueries = () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "timeline"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "reminders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/reminders/upcoming"] });
    };

    if (event.recurring) {
      createLog.mutate({
        id: tree.id,
        data: {
          type: event.type,
          date: format(new Date(), "yyyy-MM-dd"),
          notes: event.notes || undefined,
        },
      }, {
        onSuccess: () => {
          updateReminder.mutate({
            id: tree.id,
            reminderId: event.id,
            data: {
              dueDate: computeNextDueDate(
                event.date,
                event.intervalValue ?? 1,
                (event.intervalUnit ?? "days") as "days" | "weeks" | "months" | "years",
                event.excludedMonths ?? [],
              ),
            },
          }, {
            onSuccess: invalidateReminderQueries,
            onError: invalidateReminderQueries,
          });
        },
      });
      return;
    }

    createLog.mutate({
      id: tree.id,
      data: {
        type: event.type,
        date: format(new Date(), "yyyy-MM-dd"),
        notes: event.notes || undefined,
      },
    }, {
      onSuccess: () => {
        deleteReminder.mutate({ id: tree.id, reminderId: event.id }, {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "timeline"] });
            queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "reminders"] });
            queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "logs"] });
            queryClient.invalidateQueries({ queryKey: ["/api/reminders/upcoming"] });
          },
          onError: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "timeline"] });
            queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "reminders"] });
            queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "logs"] });
            queryClient.invalidateQueries({ queryKey: ["/api/reminders/upcoming"] });
          },
        });
      },
    });
  };

  const handleDeleteLog = (logId: string) => setPendingDeleteLogId(logId);

  const confirmDoDeleteLog = () => {
    if (!pendingDeleteLogId) return;
    const logId = pendingDeleteLogId;
    setPendingDeleteLogId(null);
    deleteLog.mutate({ id: tree.id, logId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "timeline"] });
        queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "logs"] });
      }
    });
  };

  const saveStatusDate = (event: { id: string; type: string; notes?: string | null }) => {
    if (!editingStatusDateValue) return;
    updateLog.mutate(
      { id: tree.id, logId: event.id, data: { type: event.type, date: editingStatusDateValue, notes: event.notes ?? undefined } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "timeline"] });
          queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "logs"] });
          setEditingStatusDateId(null);
        },
      }
    );
  };

  const handleDeleteReminder = (reminderId: string) => setPendingDeleteReminderId(reminderId);

  const confirmDoDeleteReminder = () => {
    if (!pendingDeleteReminderId) return;
    const reminderId = pendingDeleteReminderId;
    setPendingDeleteReminderId(null);
    deleteReminder.mutate({ id: tree.id, reminderId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "timeline"] });
        queryClient.invalidateQueries({ queryKey: ["/api/trees", tree.id, "reminders"] });
        queryClient.invalidateQueries({ queryKey: ["/api/reminders/upcoming"] });
      }
    });
  };

  return (
    <div>
      {/* A zero-height sticky host leaves the original page spacing unchanged. */}
      <div className="sticky top-16 z-40 h-0">
        {!notesExpanded && !careExpanded && (
          <nav
            aria-label="Tree record navigation"
            aria-hidden={!showStickyNavigation}
            className={`absolute top-0 -left-4 -right-4 md:-left-6 md:-right-6 lg:-left-8 lg:-right-8 h-10 border-b border-border/40 bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:px-6 lg:px-8 transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
              showStickyNavigation
                ? "translate-y-0 opacity-100"
                : "pointer-events-none -translate-y-2 opacity-0"
            }`}
            inert={!showStickyNavigation}
          >
            <div className="mx-auto flex h-full max-w-5xl items-center gap-1">
              <Link href={searchString ? `/?${searchString}` : "/"}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 sm:px-3"
                  aria-label="Back to Collection"
                  title="Back to Collection"
                >
                  <ArrowLeft className="h-4 w-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Back to Collection</span>
                </Button>
              </Link>

              <span className="hidden min-w-0 flex-1 truncate px-2 text-center text-xs text-muted-foreground min-[360px]:block">
                {tree.name}
              </span>

              <div className="ml-auto flex shrink-0 items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 sm:px-3"
                  aria-label="Previous tree"
                  title="Previous"
                  disabled={!prevTreeId}
                  onClick={() => prevTreeId && goToTree(prevTreeId)}
                >
                  <ChevronLeft className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Previous</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 sm:px-3"
                  aria-label="Next tree"
                  title="Next"
                  disabled={!nextTreeId}
                  onClick={() => nextTreeId && goToTree(nextTreeId)}
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-4 w-4 sm:ml-1" />
                </Button>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="px-2 sm:px-3"
                aria-label="Edit tree"
                title="Edit"
                onClick={() => setIsEditOpen(true)}
              >
                <Pencil className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Edit</span>
              </Button>
            </div>
          </nav>
        )}
      </div>
    <div className="space-y-8 pb-20 animate-in fade-in duration-500">
      {/* Top bar */}
      <div ref={topNavigationRef} className="flex justify-between items-center">
        <Link href={searchString ? `/?${searchString}` : "/"}>
          <Button variant="ghost" size="sm" className="-ml-4 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Collection
          </Button>
        </Link>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={!prevTreeId}
            onClick={() => prevTreeId && goToTree(prevTreeId)}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Previous
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!nextTreeId}
            onClick={() => nextTreeId && goToTree(nextTreeId)}
          >
            Next
            <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </div>
      </div>

      {/* Cover photo hero — repositionable banner */}
      <CoverPhotoHero
        treeId={tree.id}
        serverPhotoUrl={tree.photoUrl}
        serverCoverPosition={tree.coverPosition}
      />

      {/* Name / species + actions — full-width row below the cover photo */}
      <div className="flex flex-col gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl md:text-4xl font-serif text-foreground mb-1">{tree.name}</h1>
            {tree.isDormant && (
              <Badge
                data-testid={`badge-dormant-${tree.id}`}
                variant="outline"
                className="mb-1 gap-1 border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
              >
                <Snowflake className="h-3 w-3" />
                Dormant
              </Badge>
            )}
          </div>
          {tree.species && <p className="text-lg md:text-xl italic text-muted-foreground">{tree.species}</p>}
        </div>
        <div data-testid="tree-action-row" className="flex flex-wrap items-center justify-start gap-2">
          <UnsavedChangesDialog
            open={showEditGuard}
            onSaveAndLeave={() => {
              setShowEditGuard(false);
              editFormRef.current?.submit();
            }}
            onDiscard={() => {
              setShowEditGuard(false);
              setIsEditFormDirty(false);
              setIsEditOpen(false);
            }}
            onCancel={() => setShowEditGuard(false)}
          />
          <Dialog
            open={isEditOpen}
            onOpenChange={(open) => {
              if (!open && isEditFormDirty) {
                setShowEditGuard(true);
              } else {
                setIsEditOpen(open);
              }
            }}
          >
            <DialogTrigger asChild>
              <Button variant="outline" size="sm"><Edit2 className="w-4 h-4 mr-2" /> Edit</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Edit Tree</DialogTitle>
              </DialogHeader>
              <TreeForm
                ref={editFormRef}
                initialData={tree}
                onDirtyChange={setIsEditFormDirty}
                onSuccess={() => {
                  setIsEditFormDirty(false);
                  setIsEditOpen(false);
                }}
              />
            </DialogContent>
          </Dialog>
          <Button
            data-testid="button-toggle-dormancy"
            variant="outline"
            size="sm"
            disabled={setTreeDormancy.isPending}
            onClick={changeTreeDormancy}
          >
            {setTreeDormancy.isPending
              ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              : tree.isDormant
                ? <Sun className="mr-2 h-4 w-4" />
                : <Snowflake className="mr-2 h-4 w-4" />}
            {tree.isDormant ? "End dormancy" : "Begin dormancy"}
          </Button>
          <Button variant="outline" size="sm" onClick={handlePlantAnother}>
            <Sprout className="w-4 h-4 mr-2" />
            Plant Another Tree
          </Button>
          <Button variant="outline" size="sm" onClick={handleDuplicate}>
            <Copy className="w-4 h-4 mr-2" />
            Add Duplicate Tree
          </Button>
          {!tree.archivedDate && (
            <Button variant="outline" size="sm" onClick={openArchive}>
              <Archive className="w-4 h-4 mr-2" />
              Archive
            </Button>
          )}
          <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive border-transparent" onClick={handleDelete}>
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {tree.archivedDate && (
        <section aria-label="Archived tree" className="flex flex-col gap-3 rounded-xl border bg-muted/50 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="font-medium">Archived on {format(parseISO(tree.archivedDate), "MMM d, yyyy")}</p>
            {tree.archiveReason && <p className="text-sm">{tree.archiveReason}</p>}
            {tree.archiveNotes && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{tree.archiveNotes}</p>}
          </div>
          <Button variant="outline" size="sm" onClick={() => {
            restoreTree.reset();
            setIsRestoreOpen(true);
          }}>Restore</Button>
        </section>
      )}

      <Dialog open={isArchiveOpen} onOpenChange={(open) => {
        if (!archiveTree.isPending) setIsArchiveOpen(open);
      }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Archive tree</DialogTitle>
            <DialogDescription>Archive {tree.name} and remove its planned reminders.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            confirmArchive();
          }}>
            <fieldset disabled={archiveTree.isPending} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="archive-date">Archive date</Label>
                <Input id="archive-date" type="date" required value={archivedDate} onChange={(event) => setArchivedDate(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="archive-reason">Reason (optional)</Label>
                <select id="archive-reason" value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="">No reason</option>
                  {["Died", "Failed seedling", "Failed cutting", "Failed layer", "Failed graft", "Gave away or sold", "Other"].map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="archive-notes">Notes (optional)</Label>
                <Textarea id="archive-notes" value={archiveNotes} onChange={(event) => setArchiveNotes(event.target.value)} />
              </div>
            </fieldset>
            {previewArchive.isPending && <p role="status" className="text-sm text-muted-foreground">Checking planned reminders...</p>}
            {previewArchive.isError && (
              <div role="alert" className="space-y-2 text-sm text-destructive">
                <p>{previewArchive.error?.message || "Could not check planned reminders. Please try again."}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => previewArchive.mutate({ data: { treeIds: [tree.id] } })}>Retry preview</Button>
              </div>
            )}
            {previewArchive.isSuccess && (
              <p className="text-sm text-muted-foreground">
                {previewArchive.data.reminderCount > 0
                  ? `This tree has ${previewArchive.data.reminderCount} planned reminders (${previewArchive.data.recurringCount} recurring). They will be removed. Care history, photos and notes stay.`
                  : "Care history, photos and notes stay."}
              </p>
            )}
            {archiveTree.isError && <p role="alert" className="text-sm text-destructive">{archiveTree.error?.message || "Could not archive this tree. Please try again."}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={archiveTree.isPending} onClick={() => setIsArchiveOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={!archivedDate || !previewArchive.isSuccess || archiveTree.isPending}>
                {archiveTree.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Archive tree
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isRestoreOpen} onOpenChange={(open) => {
        if (!restoreTree.isPending) setIsRestoreOpen(open);
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore tree</AlertDialogTitle>
            <AlertDialogDescription>Restore this tree to your collection? Its old reminders will not come back.</AlertDialogDescription>
          </AlertDialogHeader>
          {restoreTree.isError && <p role="alert" className="text-sm text-destructive">{restoreTree.error?.message || "Could not restore this tree. Please try again."}</p>}
          <AlertDialogFooter>
            <Button variant="outline" disabled={restoreTree.isPending} onClick={() => setIsRestoreOpen(false)}>Cancel</Button>
            <Button disabled={restoreTree.isPending} onClick={confirmRestore}>
              {restoreTree.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Restore tree
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Content grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">

        {/* Left Col — Details */}
        <div className="md:col-span-1 space-y-6">
          <div className="bg-card p-5 rounded-xl border shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-2">Details</h3>
              <dl className="space-y-2 text-sm">
                {tree.status && tree.status !== "Dormant" && (
                  <div className="flex justify-between items-center py-1 border-b border-border/50">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd>
                      <span className={[
                        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium",
                        tree.status === "Thriving"              && "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
                        tree.status === "Healthy"               && "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
                        tree.status === "Stressed/In Distress"  && "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
                        tree.status === "Sick"                  && "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
                        tree.status === "Dead/Beyond Recovery"  && "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
                        !["Thriving","Healthy","Stressed/In Distress","Sick","Dead/Beyond Recovery"].includes(tree.status) && "bg-muted text-muted-foreground",
                      ].filter(Boolean).join(" ")}>
                        {tree.status}
                      </span>
                    </dd>
                  </div>
                )}
                <div
                  data-testid={`row-dormancy-${tree.id}`}
                  className="flex justify-between items-center py-1 border-b border-border/50"
                >
                  <dt className="text-muted-foreground">Dormancy</dt>
                  <dd className="text-right">
                    {tree.isDormant
                      ? tree.dormantSince
                        ? `Dormant since ${format(parseISO(tree.dormantSince), "MMM d, yyyy")}`
                        : "Dormant"
                      : "Active"}
                  </dd>
                </div>
                {tree.stage && (
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <dt className="text-muted-foreground">Stage</dt>
                    <dd className="text-right max-w-[60%]">{tree.stage}</dd>
                  </div>
                )}
                {tree.acquiredDate && (
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <dt className="text-muted-foreground">Acquired</dt>
                    <dd>{format(parseISO(tree.acquiredDate), 'MMM yyyy')}</dd>
                  </div>
                )}
                {tree.climate && (
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <dt className="text-muted-foreground">Climate</dt>
                    <dd>{tree.climate}</dd>
                  </div>
                )}
                {tree.foliage && (
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <dt className="text-muted-foreground">Foliage</dt>
                    <dd>{tree.foliage}</dd>
                  </div>
                )}
                {tree.style && (
                  <div className="flex justify-between py-1 border-b border-border/50">
                    <dt className="text-muted-foreground">Style</dt>
                    <dd>{tree.style}</dd>
                  </div>
                )}
                {tree.tags && tree.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {tree.tags.map(tag => (
                      <Badge key={tag} variant="secondary" className="text-[10px] font-normal">{tag}</Badge>
                    ))}
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>

        {/* Right Col — Name, Notes, Care Journal */}
        <div className="md:col-span-2 space-y-8">
          {tree.notes && (
            <div className="bg-card/50 rounded-xl border border-primary/10 overflow-hidden">
              {/* Panel header */}
              <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <ScrollText className="w-4 h-4" />
                  <span className="text-xs font-medium uppercase tracking-widest">Notes (Markdown supported)</span>
                </div>
                <button
                  onClick={() => setNotesExpanded(true)}
                  className="flex items-center gap-1.5 text-xs text-primary/70 hover:text-primary font-medium px-2 py-1 rounded-md hover:bg-primary/10 transition-colors"
                  aria-label="Expand notes to full screen"
                >
                  <span className="hidden sm:inline">Expand</span>
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Scrollable content */}
              <div className="overflow-y-auto px-5 pb-5" style={{ maxHeight: "60vh" }}>
                <div className="prose prose-sm md:prose-base dark:prose-invert max-w-none prose-headings:font-serif prose-headings:text-foreground prose-p:text-muted-foreground prose-strong:text-foreground prose-li:text-muted-foreground prose-a:text-primary">
                  <ReactMarkdown>{tree.notes}</ReactMarkdown>
                </div>
              </div>
            </div>
          )}

          {/* Notes full-screen overlay */}
          <UnsavedChangesDialog
            open={showNotesGuard}
            onSaveAndLeave={() => saveNotes(true)}
            onDiscard={() => {
              setShowNotesGuard(false);
              setNotesExpanded(false);
            }}
            onCancel={() => setShowNotesGuard(false)}
          />
          {notesExpanded && tree.notes && (
            <div
              className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex flex-col animate-in fade-in duration-200"
              role="dialog"
              aria-modal="true"
              aria-label="Notes (Markdown supported) — full view"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b bg-card shrink-0">
                <div className="flex items-center gap-2.5 text-primary min-w-0">
                  <ScrollText className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg leading-tight truncate">Notes (Markdown supported)</h2>
                    <p className="text-xs text-muted-foreground truncate">{tree.name}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isNotesEditing ? (
                    <>
                      <Button variant="ghost" size="sm" onClick={cancelNotesEditing} disabled={updateNotes.isPending}>
                        Cancel
                      </Button>
                      <Button size="sm" onClick={() => saveNotes()} disabled={updateNotes.isPending}>
                        {updateNotes.isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                        {updateNotes.isPending ? "Saving..." : "Save"}
                      </Button>
                    </>
                  ) : (
                    <button
                      onClick={startNotesEditing}
                      className="p-2 rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                      aria-label="Edit notes"
                    >
                      <Pencil className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    onClick={closeNotes}
                    disabled={updateNotes.isPending}
                    className="p-2 rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground disabled:opacity-50"
                    aria-label="Close full-screen notes"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 max-w-3xl w-full mx-auto flex flex-col">
                {isNotesEditing ? (
                  <>
                    {notesSaveError && <p role="alert" className="text-sm text-destructive mb-3">{notesSaveError}</p>}
                    <textarea
                      ref={notesTextareaRef}
                      aria-label="Notes"
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      readOnly={updateNotes.isPending}
                      className="flex-1 min-h-0 w-full resize-none rounded-md border border-input bg-background px-3 py-3 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </>
                ) : (
                  <div className="prose prose-sm md:prose-base dark:prose-invert max-w-none prose-headings:font-serif prose-headings:text-foreground prose-p:text-muted-foreground prose-strong:text-foreground prose-li:text-muted-foreground prose-a:text-primary">
                    <ReactMarkdown>{tree.notes}</ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Progression gallery — below the name/notes, full right-col width */}
          <div className="pt-2">
            <ProgressionGallery
              treeId={tree.id}
              treePhotoUrl={tree.photoUrl}
              coverPosition={tree.coverPosition}
            />
          </div>

          <div className="space-y-6 pt-6 border-t">
            {/* Care Journal header */}
            <div className="space-y-2">
              <h2 className="text-2xl font-serif">Care Journal</h2>
              <div className="flex gap-2 items-center">
                <Dialog open={isLogOpen} onOpenChange={setIsLogOpen}>
                  <DialogTrigger asChild>
                    <Button variant="secondary" size="sm"><Scissors className="w-4 h-4 mr-2" /> Log Care</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Add Care Log</DialogTitle></DialogHeader>
                    <LogForm treeId={tree.id} onSuccess={() => setIsLogOpen(false)} />
                  </DialogContent>
                </Dialog>
                <Dialog open={isReminderOpen} onOpenChange={setIsReminderOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm"><Calendar className="w-4 h-4 mr-2" /> Plan</Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[85vh] overflow-y-auto">
                    <DialogHeader><DialogTitle>Schedule Care</DialogTitle></DialogHeader>
                    {isReminderOpen && <ReminderForm treeId={tree.id} onSuccess={() => setIsReminderOpen(false)} />}
                  </DialogContent>
                </Dialog>
                <button
                  onClick={() => setCareExpanded(true)}
                  className="flex items-center gap-1.5 text-xs text-primary/70 hover:text-primary font-medium px-2 py-1.5 rounded-md hover:bg-primary/10 transition-colors border border-transparent hover:border-primary/20"
                  aria-label="Expand Care Journal to full screen"
                >
                  <span className="hidden sm:inline">Expand</span>
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex rounded-md border overflow-hidden text-xs font-medium w-fit">
                {(["all", "completed", "planned"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setCareFilter(f)}
                    className={`px-3 py-1.5 capitalize transition-colors ${careFilter === f ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable timeline */}
            <div className="overflow-y-auto max-h-[80vh]">
              <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-border before:to-transparent">
                {filteredTimeline?.length === 0 && (
                  <div className="text-center py-12 text-muted-foreground text-sm italic">
                    {careFilter === "all" ? "The pages are blank. Start logging care." : `No ${careFilter} entries.`}
                  </div>
                )}
                {filteredTimeline?.map((event) => {
                  const isReminder = event.kind === "reminder";
                  const isCompleted = isReminder && event.completed;
                  const isStatusChange = event.kind === "log" && event.type === "Status Change";
                  const date = parseISO(event.date);
                  return (
                    <div key={event.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                      <div className={`flex items-center justify-center w-10 h-10 rounded-full border-4 border-background bg-card shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 relative z-10 ${isStatusChange ? "text-amber-500" : "text-primary"}`}>
                        {isReminder ? (
                          <button onClick={() => handleToggleReminder(event)} className="hover:text-primary transition-colors focus:outline-none">
                            {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5 opacity-50 hover:opacity-100" />}
                          </button>
                        ) : isStatusChange ? (
                          <Activity className="w-4 h-4" />
                        ) : (
                          <Leaf className="w-4 h-4 opacity-70" />
                        )}
                      </div>
                      <div className={`w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-xl border bg-card shadow-sm transition-all hover:shadow-md ${isStatusChange ? "border-amber-200 dark:border-amber-800/50 bg-amber-50/30 dark:bg-amber-900/10" : ""}`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className={`font-medium ${isReminder && !isCompleted ? 'text-primary' : isStatusChange ? 'text-amber-700 dark:text-amber-400' : 'text-foreground'}`}>
                            {isStatusChange ? "Health Status Changed" : event.type} {isReminder && !isCompleted && "(Planned)"}
                          </span>
                          <div className="flex items-center gap-1">
                            {isStatusChange ? (
                              editingStatusDateId === event.id ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="date"
                                    value={editingStatusDateValue}
                                    onChange={(e) => setEditingStatusDateValue(e.target.value)}
                                    className="min-w-0 text-xs border rounded px-1.5 py-0.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                    autoFocus
                                  />
                                  <button
                                    onClick={() => saveStatusDate(event)}
                                    disabled={updateLog.isPending}
                                    className="p-1 rounded hover:bg-primary/10 text-primary transition-colors shrink-0"
                                    aria-label="Save date"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setEditingStatusDateId(null)}
                                    disabled={updateLog.isPending}
                                    className="p-1 rounded hover:bg-muted text-muted-foreground transition-colors shrink-0"
                                    aria-label="Cancel"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  className="group/date flex items-center gap-1 text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded hover:text-foreground transition-colors"
                                  onClick={() => {
                                    setEditingStatusDateId(event.id);
                                    setEditingStatusDateValue(event.date);
                                  }}
                                  title="Click to edit date"
                                >
                                  <time>{format(date, 'MMM d, yyyy')}</time>
                                  <Pencil className="w-2.5 h-2.5 opacity-0 group-hover/date:opacity-50 transition-opacity shrink-0" />
                                </button>
                              )
                            ) : (
                              <time className="text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded">
                                {format(date, 'MMM d, yyyy')}
                              </time>
                            )}
                            {!isStatusChange && (
                              <button
                                onClick={() => isReminder
                                  ? setEditingReminder({
                                    id: event.id,
                                    type: event.type,
                                    dueDate: event.date,
                                    notes: event.notes,
                                    recurring: event.recurring,
                                    intervalValue: event.intervalValue,
                                    intervalUnit: event.intervalUnit,
                                    excludedMonths: event.excludedMonths,
                                  })
                                  : setEditingLog({ id: event.id, type: event.type, date: event.date, notes: event.notes })
                                }
                                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                aria-label="Edit"
                              ><Pencil className="w-3 h-3" /></button>
                            )}
                            <button
                              onClick={() => isReminder ? handleDeleteReminder(event.id) : handleDeleteLog(event.id)}
                              className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                              aria-label="Delete"
                            ><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </div>
                        {event.notes && (
                          <p className={`text-sm mt-2 ${isStatusChange ? 'text-amber-700/80 dark:text-amber-400/80 font-medium' : 'text-muted-foreground'}`}>
                            {event.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Care Journal full-screen overlay */}
          {careExpanded && (
            <div
              className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex flex-col animate-in fade-in duration-200"
              role="dialog"
              aria-modal="true"
              aria-label="Care Journal — full view"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b bg-card shrink-0">
                <div className="flex items-center gap-2.5 text-primary">
                  <Scissors className="w-5 h-5" />
                  <div>
                    <h2 className="font-serif text-lg leading-tight">Care Journal</h2>
                    <p className="text-xs text-muted-foreground">{tree.name} · {filteredTimeline?.length ?? 0} entr{filteredTimeline?.length === 1 ? 'y' : 'ies'}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex items-center gap-2">
                    <Dialog open={isLogOpen} onOpenChange={setIsLogOpen}>
                      <DialogTrigger asChild>
                        <Button variant="secondary" size="sm"><Scissors className="w-4 h-4 mr-2" /> Log Care</Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader><DialogTitle>Add Care Log</DialogTitle></DialogHeader>
                        <LogForm treeId={tree.id} onSuccess={() => setIsLogOpen(false)} />
                      </DialogContent>
                    </Dialog>
                    <Dialog open={isReminderOpen} onOpenChange={setIsReminderOpen}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm"><Calendar className="w-4 h-4 mr-2" /> Plan</Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[85vh] overflow-y-auto">
                        <DialogHeader><DialogTitle>Schedule Care</DialogTitle></DialogHeader>
                        {isReminderOpen && <ReminderForm treeId={tree.id} onSuccess={() => setIsReminderOpen(false)} />}
                      </DialogContent>
                    </Dialog>
                    <button
                      onClick={() => setCareExpanded(false)}
                      className="p-2 rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                      aria-label="Close full-screen care journal"
                    ><X className="w-5 h-5" /></button>
                  </div>
                  <div className="flex rounded-md border overflow-hidden text-xs font-medium">
                    {(["all", "completed", "planned"] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setCareFilter(f)}
                        className={`px-3 py-1.5 capitalize transition-colors ${careFilter === f ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-6 max-w-4xl w-full mx-auto">
                <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-border before:to-transparent">
                  {filteredTimeline?.length === 0 && (
                    <div className="text-center py-12 text-muted-foreground text-sm italic">
                      {careFilter === "all" ? "The pages are blank. Start logging care." : `No ${careFilter} entries.`}
                    </div>
                  )}
                  {filteredTimeline?.map((event) => {
                    const isReminder = event.kind === "reminder";
                    const isCompleted = isReminder && event.completed;
                    const isStatusChange = event.kind === "log" && event.type === "Status Change";
                    const date = parseISO(event.date);
                    return (
                      <div key={event.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                        <div className={`flex items-center justify-center w-10 h-10 rounded-full border-4 border-background bg-card shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 relative z-10 ${isStatusChange ? "text-amber-500" : "text-primary"}`}>
                          {isReminder ? (
                            <button onClick={() => handleToggleReminder(event)} className="hover:text-primary transition-colors focus:outline-none">
                              {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5 opacity-50 hover:opacity-100" />}
                            </button>
                          ) : isStatusChange ? (
                            <Activity className="w-4 h-4" />
                          ) : (
                            <Leaf className="w-4 h-4 opacity-70" />
                          )}
                        </div>
                        <div className={`w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-xl border bg-card shadow-sm transition-all hover:shadow-md ${isStatusChange ? "border-amber-200 dark:border-amber-800/50 bg-amber-50/30 dark:bg-amber-900/10" : ""}`}>
                          <div className="flex items-center justify-between mb-1">
                            <span className={`font-medium ${isReminder && !isCompleted ? 'text-primary' : isStatusChange ? 'text-amber-700 dark:text-amber-400' : 'text-foreground'}`}>
                              {isStatusChange ? "Health Status Changed" : event.type} {isReminder && !isCompleted && "(Planned)"}
                            </span>
                            <div className="flex items-center gap-1">
                              {isStatusChange ? (
                                editingStatusDateId === event.id ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="date"
                                      value={editingStatusDateValue}
                                      onChange={(e) => setEditingStatusDateValue(e.target.value)}
                                      className="min-w-0 text-xs border rounded px-1.5 py-0.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                      autoFocus
                                    />
                                    <button
                                      onClick={() => saveStatusDate(event)}
                                      disabled={updateLog.isPending}
                                      className="p-1 rounded hover:bg-primary/10 text-primary transition-colors shrink-0"
                                      aria-label="Save date"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => setEditingStatusDateId(null)}
                                      disabled={updateLog.isPending}
                                      className="p-1 rounded hover:bg-muted text-muted-foreground transition-colors shrink-0"
                                      aria-label="Cancel"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    className="group/date flex items-center gap-1 text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded hover:text-foreground transition-colors"
                                    onClick={() => {
                                      setEditingStatusDateId(event.id);
                                      setEditingStatusDateValue(event.date);
                                    }}
                                    title="Click to edit date"
                                  >
                                    <time>{format(date, 'MMM d, yyyy')}</time>
                                    <Pencil className="w-2.5 h-2.5 opacity-0 group-hover/date:opacity-50 transition-opacity shrink-0" />
                                  </button>
                                )
                              ) : (
                                <time className="text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded">
                                  {format(date, 'MMM d, yyyy')}
                                </time>
                              )}
                              {!isStatusChange && (
                                <button
                                  onClick={() => isReminder
                                    ? setEditingReminder({
                                      id: event.id,
                                      type: event.type,
                                      dueDate: event.date,
                                      notes: event.notes,
                                      recurring: event.recurring,
                                      intervalValue: event.intervalValue,
                                      intervalUnit: event.intervalUnit,
                                      excludedMonths: event.excludedMonths,
                                    })
                                    : setEditingLog({ id: event.id, type: event.type, date: event.date, notes: event.notes })
                                  }
                                  className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  aria-label="Edit"
                                ><Pencil className="w-3 h-3" /></button>
                              )}
                              <button
                                onClick={() => isReminder ? handleDeleteReminder(event.id) : handleDeleteLog(event.id)}
                                className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                                aria-label="Delete"
                              ><Trash2 className="w-3 h-3" /></button>
                            </div>
                          </div>
                          {event.notes && (
                            <p className={`text-sm mt-2 ${isStatusChange ? 'text-amber-700/80 dark:text-amber-400/80 font-medium' : 'text-muted-foreground'}`}>
                              {event.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit log dialog */}
      <Dialog open={!!editingLog} onOpenChange={(open) => { if (!open) setEditingLog(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Care Log</DialogTitle>
          </DialogHeader>
          {editingLog && (
            <LogForm
              treeId={tree.id}
              initialData={editingLog}
              onSuccess={() => setEditingLog(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Edit reminder dialog */}
      <Dialog open={!!editingReminder} onOpenChange={(open) => { if (!open) setEditingReminder(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Reminder</DialogTitle>
          </DialogHeader>
          {editingReminder && (
            <ReminderForm
              treeId={tree.id}
              initialData={editingReminder}
              onSuccess={() => setEditingReminder(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* ── Confirmation dialogs (replace native confirm() to avoid browser "embedded page" prompt) ── */}

      <AlertDialog open={confirmDeleteTree} onOpenChange={setConfirmDeleteTree}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Tree?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{tree.name}</strong>? All care logs, reminders, and photos will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setConfirmDeleteTree(false)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDoDeleteTree} disabled={deleteTree.isPending}>
              {deleteTree.isPending ? "Deleting…" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={pendingDeleteLogId !== null} onOpenChange={(open) => { if (!open) setPendingDeleteLogId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Care Log Entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This care log entry will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setPendingDeleteLogId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDoDeleteLog} disabled={deleteLog.isPending}>
              {deleteLog.isPending ? "Deleting…" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={pendingDeleteReminderId !== null} onOpenChange={(open) => { if (!open) setPendingDeleteReminderId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Planned Reminder?</AlertDialogTitle>
            <AlertDialogDescription>
              This planned care reminder will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setPendingDeleteReminderId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDoDeleteReminder} disabled={deleteReminder.isPending}>
              {deleteReminder.isPending ? "Deleting…" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </div>
  );
}

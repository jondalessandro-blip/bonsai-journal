import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, CircleAlert, Leaf } from "lucide-react";
import { Link } from "wouter";
import { listTrees, type Tree } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Lightbox } from "@/components/Lightbox";
import {
  countTreesAtStage,
  getRoadmapStage,
  getRoadmapStages,
  type RoadmapStage,
} from "@/lib/roadmap";

const PAGE_SIZE = 200;
const ROADMAP_IMAGE = "/roadmap/bonsai-roadmap.webp";

type RoadmapPanelProps = {
  selectedStage: number;
  currentMonth: number;
  calendarHref: (tab: string, month?: number, stage?: number) => string;
  onStageChange: (stage: number) => void;
};

function StageDetails({
  stage,
  currentMonth,
  calendarHref,
  onPrevious,
  onNext,
}: {
  stage: RoadmapStage;
  currentMonth: number;
  calendarHref: RoadmapPanelProps["calendarHref"];
  onPrevious: () => void;
  onNext: () => void;
}) {
  const stages = getRoadmapStages();
  const isFirst = stage.stage === stages[0]?.stage;
  const isLast = stage.stage === stages[stages.length - 1]?.stage;

  return (
    <Card data-testid="roadmap-detail-panel">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Stage {stage.stage}
          </span>
          <span className="text-sm text-muted-foreground">{stage.time}</span>
        </div>
        <CardTitle className="font-serif text-2xl">{stage.title}</CardTitle>
        <CardDescription className="max-w-3xl text-base leading-relaxed">
          {stage.aim}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-6 md:grid-cols-3">
          <section>
            <h3 className="font-medium text-foreground">Key steps</h3>
            <ul className="mt-3 space-y-3">
              {stage.steps.map((step) => (
                <li key={step} className="flex items-start gap-2.5 text-sm leading-relaxed">
                  <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-5">
            <div>
              <h3 className="font-medium text-foreground">Common mistakes</h3>
              <ul className="mt-3 space-y-2.5">
                {stage.mistakes.map((mistake) => (
                  <li key={mistake} className="flex items-start gap-2.5 text-sm leading-relaxed">
                    <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span>{mistake}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-border/70 bg-muted/30 p-4">
              <h3 className="font-medium text-foreground">Ready for the next stage when</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{stage.ready}</p>
            </div>
          </section>

          <section className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <h3 className="font-medium text-primary">How the app helps</h3>
            <ul className="mt-3 space-y-2.5">
              {stage.app.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-sm leading-relaxed">
                  <Leaf aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={isFirst} onClick={onPrevious}>
              <ChevronLeft aria-hidden="true" className="mr-1 h-4 w-4" />
              Previous stage
            </Button>
            <Button variant="outline" size="sm" disabled={isLast} onClick={onNext}>
              Next stage
              <ChevronRight aria-hidden="true" className="ml-1 h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="sm">
              <Link href={`/?stage=${encodeURIComponent(stage.stageValue)}&roadmap=${stage.stage}`}>
                View my trees in this stage
              </Link>
            </Button>
            <Link
              href={calendarHref("guide", currentMonth)}
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            >
              Open this month&apos;s guide
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function RoadmapPanel({
  selectedStage,
  currentMonth,
  calendarHref,
  onStageChange,
}: RoadmapPanelProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const stages = getRoadmapStages();
  const selected = getRoadmapStage(selectedStage) ?? stages[0];
  const treesQuery = useInfiniteQuery({
    queryKey: ["/api/trees", { limit: PAGE_SIZE, purpose: "roadmap-stage-counts" }],
    queryFn: ({ pageParam }) =>
      listTrees({ limit: PAGE_SIZE, offset: pageParam as number }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === PAGE_SIZE ? allPages.length * PAGE_SIZE : undefined,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (
      treesQuery.hasNextPage &&
      !treesQuery.isFetchingNextPage &&
      !treesQuery.isError
    ) {
      void treesQuery.fetchNextPage();
    }
  }, [
    treesQuery.fetchNextPage,
    treesQuery.hasNextPage,
    treesQuery.isError,
    treesQuery.isFetchingNextPage,
  ]);

  const trees = useMemo(
    () => treesQuery.data?.pages.flat() ?? [],
    [treesQuery.data],
  );
  const setStage = (stage: number) => onStageChange(stage);

  const imageButton = (mobile = false) => (
    <button
      type="button"
      aria-label="Open the bonsai roadmap full screen"
      onClick={() => setLightboxOpen(true)}
      className={`group relative block overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
        mobile ? "h-20 w-28 shrink-0 md:hidden" : "hidden min-h-[17rem] w-full md:block"
      }`}
    >
      <img
        src={ROADMAP_IMAGE}
        alt="Bonsai Roadmap, showing four stages from source and propagation through refinement and seasonal care"
        className={`h-full w-full object-cover transition-transform group-hover:scale-[1.02] ${
          mobile ? "object-[center_35%]" : "object-center"
        }`}
      />
      <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white">
        {mobile ? "Opens full screen" : "Tap to enlarge"}
      </span>
    </button>
  );

  const renderStage = (stage: RoadmapStage) => {
    const isSelected = selected.stage === stage.stage;
    const count = countTreesAtStage(trees as Tree[], stage.stageValue);
    const countText = treesQuery.isError
      ? "Tree count unavailable"
      : treesQuery.isLoading || treesQuery.hasNextPage
        ? "Loading tree count…"
        : count === 0
          ? "No trees yet"
          : `${count} of your trees`;

    return (
      <article
        key={stage.stage}
        className={`rounded-xl border bg-card p-3 transition-colors ${
          isSelected ? "border-primary ring-1 ring-primary/20" : "border-border/70"
        }`}
        data-testid={`roadmap-stage-${stage.stage}`}
      >
        <button
          type="button"
          aria-expanded={isSelected}
          aria-label={`Stage ${stage.stage} of 4: ${stage.title}`}
          onClick={() => setStage(stage.stage)}
          className="w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <div className="flex items-start gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
              }`}
            >
              {stage.stage}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Stage {stage.stage} of 4
              </p>
              <h3 className="mt-1 font-serif text-lg leading-snug text-foreground">{stage.title}</h3>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{stage.blurb}</p>
          <p className="mt-3 text-xs font-medium text-primary" aria-live="polite">{countText}</p>
        </button>
        {isSelected && (
          <div className="mt-4 border-t border-border/70 pt-4 md:hidden">
            <StageDetails
              stage={stage}
              currentMonth={currentMonth}
              calendarHref={calendarHref}
              onPrevious={() => setStage(Math.max(stages[0].stage, stage.stage - 1))}
              onNext={() => setStage(Math.min(stages[stages.length - 1].stage, stage.stage + 1))}
            />
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5" data-testid="roadmap-panel">
      <Card>
        <CardContent className="grid gap-5 p-4 md:grid-cols-[minmax(0,3fr)_minmax(16rem,2fr)] md:items-center md:p-6">
          {imageButton()}
          <div className="space-y-4">
            <div className="flex gap-4 md:hidden">
              {imageButton(true)}
              <div className="flex min-w-0 flex-col justify-center">
                <p className="font-serif text-lg font-semibold leading-snug text-foreground">
                  From potential to a masterpiece
                </p>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="mt-2 text-left text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  See the whole roadmap
                </button>
              </div>
            </div>
            <h2 className="hidden font-serif text-2xl text-foreground md:block">
              From potential to a masterpiece
            </h2>
            <p className="text-sm leading-relaxed text-foreground/90">
              Most bonsai pass through the same four stages: healthy roots, a strong trunk, well placed branches, then years of refinement. Pick a stage below for what to aim for, how long it usually takes, and how to tell when your tree is ready to move on.
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              These stages match the Development Stage field on each tree, so you can see which of your trees sit where.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-4">
        {stages.map(renderStage)}
      </div>

      <div className="hidden md:block">
        <StageDetails
          stage={selected}
          currentMonth={currentMonth}
          calendarHref={calendarHref}
          onPrevious={() => setStage(Math.max(stages[0].stage, selected.stage - 1))}
          onNext={() => setStage(Math.min(stages[stages.length - 1].stage, selected.stage + 1))}
        />
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/[0.03] p-4 md:flex-row md:items-center md:justify-between md:px-5">
        <div>
          <h2 className="font-serif text-lg font-semibold text-foreground">The seasonal cycle</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Spring grow and prune, summer grow and pinch, autumn prepare and protect, winter rest. Your Care Calendar sets the timing for your zone.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link href={calendarHref("calendar", currentMonth)}>Go to Calendar</Link>
        </Button>
      </section>

      {lightboxOpen && (
        <Lightbox
          src={ROADMAP_IMAGE}
          alt="Bonsai Roadmap, a visual guide to four stages of bonsai development"
          onClose={() => setLightboxOpen(false)}
          onPrev={() => {}}
          onNext={() => {}}
          hasPrev={false}
          hasNext={false}
        />
      )}
    </div>
  );
}

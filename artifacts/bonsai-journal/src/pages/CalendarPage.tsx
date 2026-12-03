import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import {
  generateCalendar,
  mergeIdenticalTasks,
  type Group,
  type Zone,
} from "@/lib/calendarEngine";
import zonesJson from "@/data/careCalendar/zones.json";
import groupsJson from "@/data/careCalendar/groups.json";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { getMonthlyGuide } from "@/lib/monthlyGuide";
import { MonthlyGuidePanel } from "@/components/MonthlyGuidePanel";
import { RoadmapPanel } from "@/components/RoadmapPanel";

const zones = zonesJson as Zone[];
const groups = groupsJson as unknown as Group[];

const STORAGE_KEY = "bonsai:careCalendar";
const DEFAULT_ZONE_ID = "5b";
const DEFAULT_GROUP_IDS = ["hardy_deciduous"];

type CalendarPreferences = {
  zoneId: string;
  groupIds: string[];
  includeOptional: boolean;
};

const GROUP_STYLES: Record<string, string> = {
  hardy_deciduous:
    "border-l-green-600/70 bg-green-50/50 dark:bg-green-950/20",
  pine_two_flush: "border-l-blue-600/70 bg-blue-50/50 dark:bg-blue-950/20",
  pine_one_flush: "border-l-teal-600/70 bg-teal-50/50 dark:bg-teal-950/20",
  juniper: "border-l-emerald-700/70 bg-emerald-50/50 dark:bg-emerald-950/20",
  tropical: "border-l-amber-600/70 bg-amber-50/50 dark:bg-amber-950/20",
};

function defaultPreferences(): CalendarPreferences {
  return {
    zoneId: DEFAULT_ZONE_ID,
    groupIds: [...DEFAULT_GROUP_IDS],
    includeOptional: false,
  };
}

function isValidPreferences(value: unknown): value is CalendarPreferences {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Partial<CalendarPreferences>;
  return (
    typeof candidate.zoneId === "string" &&
    Array.isArray(candidate.groupIds) &&
    candidate.groupIds.every((groupId) => typeof groupId === "string") &&
    typeof candidate.includeOptional === "boolean"
  );
}

function readPreferences(): CalendarPreferences {
  const fallback = defaultPreferences();

  try {
    if (typeof window === "undefined") return fallback;

    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return fallback;

    const parsed: unknown = JSON.parse(stored);
    if (!isValidPreferences(parsed)) return fallback;

    const hasKnownZone = zones.some((zone) => zone.id === parsed.zoneId);
    const hasOnlyKnownGroups = parsed.groupIds.every((groupId) =>
      groups.some((group) => group.group_id === groupId),
    );
    if (!hasKnownZone || !hasOnlyKnownGroups) return fallback;

    return {
      zoneId: parsed.zoneId,
      groupIds: [...parsed.groupIds],
      includeOptional: parsed.includeOptional,
    };
  } catch {
    return fallback;
  }
}

export default function CalendarPage() {
  const [preferences, setPreferences] = useState<CalendarPreferences>(
    readPreferences,
  );
  const search = useSearch();
  const [location, setLocation] = useLocation();

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Storage is optional; the calendar remains usable when it is unavailable.
    }
  }, [preferences]);

  const selectedZone =
    zones.find((zone) => zone.id === preferences.zoneId) ??
    zones.find((zone) => zone.id === DEFAULT_ZONE_ID) ??
    zones[0];

  const selectedGroups = useMemo(
    () =>
      groups.filter((group) =>
        preferences.groupIds.includes(group.group_id),
      ),
    [preferences.groupIds],
  );

  const calendar = useMemo(
    () =>
      generateCalendar(selectedZone, selectedGroups, {
        includeOptional: preferences.includeOptional,
      }),
    [preferences.includeOptional, selectedGroups, selectedZone],
  );

  const currentMonth = new Date().getMonth() + 1;
  const searchParams = new URLSearchParams(search);
  const tabParam = searchParams.get("tab");
  const activeTab =
    tabParam === "guide" || tabParam === "roadmap" ? tabParam : "calendar";
  const monthParam = searchParams.get("month");
  const selectedMonth =
    monthParam !== null && /^(?:[1-9]|1[0-2])$/.test(monthParam)
      ? Number(monthParam)
      : currentMonth;
  const stageParam = searchParams.get("stage");
  const selectedStage =
    stageParam !== null && /^[1-4]$/.test(stageParam)
      ? Number(stageParam)
      : 1;

  const calendarHref = (
    tab: string,
    month = selectedMonth,
    stage = selectedStage,
  ) => {
    const params = new URLSearchParams(search);
    if (tab === "calendar") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    params.set("month", String(month));
    if (tab === "roadmap" && stage !== 1) {
      params.set("stage", String(stage));
    } else {
      params.delete("stage");
    }
    return `${location}?${params.toString()}`;
  };

  const changeCalendarView = (
    tab: string,
    month = selectedMonth,
    stage = selectedStage,
  ) => {
    setLocation(calendarHref(tab, month, stage), { replace: true });
  };

  const handleGroupChange = (groupId: string, checked: boolean) => {
    setPreferences((current) => ({
      ...current,
      groupIds: checked
        ? [...current.groupIds, groupId]
        : current.groupIds.filter((id) => id !== groupId),
    }));
  };

  return (
    <div className="space-y-8 pb-12 animate-in fade-in duration-500">
      <header className="space-y-2">
        <h1 className="font-serif text-3xl text-foreground">Care Calendar</h1>
        <p className="max-w-3xl text-muted-foreground">
          {activeTab === "guide"
            ? "General month-by-month guidance for cold-winter climates. Timing varies with your region and the season, so always go by what your trees are actually doing."
            : activeTab === "roadmap"
              ? "The long view of growing a bonsai, in four stages. Every tree moves at its own pace, so use this as a guide to where your tree is and what comes next."
              : "These are typical timings for your climate zone. Dates are approximate, so always go by what your tree is actually doing."}
        </p>
      </header>

      <Tabs
        value={activeTab}
        onValueChange={(tab) =>
          changeCalendarView(tab, selectedMonth, selectedStage)
        }
      >
        <TabsList aria-label="Care calendar views">
          <TabsTrigger value="calendar" data-testid="tab-calendar">
            Calendar
          </TabsTrigger>
          <TabsTrigger value="guide" data-testid="tab-monthly-guide">
            Monthly Guide
          </TabsTrigger>
          <TabsTrigger value="roadmap" data-testid="tab-roadmap">
            Roadmap
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calendar" className="mt-6 space-y-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Build your calendar</CardTitle>
          <CardDescription>
            Choose a zone and the kinds of trees you are caring for.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-7">
          <div className="space-y-2">
            <label
              htmlFor="calendar-zone"
              className="text-sm font-medium text-foreground"
            >
              Step 1: Choose your climate zone
            </label>
            <Select
              value={selectedZone.id}
              onValueChange={(zoneId) =>
                setPreferences((current) => ({ ...current, zoneId }))
              }
            >
              <SelectTrigger id="calendar-zone" className="max-w-md">
                <SelectValue placeholder="Choose a zone" />
              </SelectTrigger>
              <SelectContent>
                {zones.map((zone) => (
                  <SelectItem key={zone.id} value={zone.id}>
                    {zone.display}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-foreground">
              Step 2: Choose your tree groups
            </legend>
            <div className="grid gap-3 md:grid-cols-2">
              {groups.map((group) => {
                const inputId = `calendar-group-${group.group_id}`;
                const checked = preferences.groupIds.includes(group.group_id);

                return (
                  <label
                    key={group.group_id}
                    htmlFor={inputId}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/70 p-3 transition-colors hover:bg-muted/50"
                  >
                    <Checkbox
                      id={inputId}
                      checked={checked}
                      onCheckedChange={(value) =>
                        handleGroupChange(group.group_id, value === true)
                      }
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-medium">
                        <span aria-hidden="true" className="text-lg">
                          {group.icon}
                        </span>
                        {group.label}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        {group.examples}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border/70 p-3">
            <div className="space-y-1">
              <label
                htmlFor="calendar-advanced"
                className="text-sm font-medium text-foreground"
              >
                Show advanced tasks
              </label>
              <p className="text-xs text-muted-foreground">
                Adds defoliation and bud selection, which suit experienced growers and strong, healthy trees.
              </p>
            </div>
            <Switch
              id="calendar-advanced"
              checked={preferences.includeOptional}
              onCheckedChange={(includeOptional) =>
                setPreferences((current) => ({
                  ...current,
                  includeOptional,
                }))
              }
              aria-label="Show advanced tasks (defoliation, bud selection)"
            />
          </div>
        </CardContent>
      </Card>

      {calendar.zoneNotes.length > 0 && (
        <Alert className="border-primary/20 bg-primary/5">
          <AlertTitle>Zone notes for {selectedZone.label}</AlertTitle>
          <AlertDescription>
            <ul className="space-y-2">
              {calendar.zoneNotes.flatMap((zoneNote) =>
                zoneNote.notes.map((note) => (
                  <li key={`${zoneNote.group_id}-${note}`}>
                    <span className="font-medium">{zoneNote.group_label}:</span>{" "}
                    {note}
                  </li>
                )),
              )}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="calendar-months-heading" className="space-y-4">
        <div>
          <h2
            id="calendar-months-heading"
            className="font-serif text-2xl text-foreground"
          >
            Your year at a glance
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Tasks are shown in approximate timing order for {selectedZone.display}.
          </p>
        </div>

        <div className="space-y-4">
          {selectedGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Tick at least one tree group above to see your calendar.
            </p>
          ) : (
            calendar.months.map((month) => {
              const mergedTasks = mergeIdenticalTasks(month.tasks);
              const singleGroupSections = groups
                .map((group) => ({
                  heading: group.short_label,
                  groupId: group.group_id,
                  tasks: mergedTasks.filter(
                    (mergedTask) =>
                      mergedTask.groups.length === 1 &&
                      mergedTask.groups[0].group_id === group.group_id,
                  ),
                }))
                .filter((section) => section.tasks.length > 0);
              const severalGroupsTasks = mergedTasks.filter(
                (mergedTask) => mergedTask.groups.length > 1,
              );
              const sections = [
                ...singleGroupSections,
                ...(severalGroupsTasks.length > 0
                  ? [
                      {
                        heading: "Several groups",
                        groupId: "several-groups",
                        tasks: severalGroupsTasks,
                      },
                    ]
                  : []),
              ];

              return (
                <Card key={month.month}>
                  <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
                    <CardTitle className="text-xl">{month.monthName}</CardTitle>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      {month.month === currentMonth && (
                        <Badge variant="secondary">This month</Badge>
                      )}
                      {getMonthlyGuide(month.month) && (
                        <Link
                          href={calendarHref("guide", month.month)}
                          replace
                          onClick={() =>
                            window.scrollTo({ top: 0, behavior: "smooth" })
                          }
                          className="text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          data-testid={`link-monthly-guide-${month.month}`}
                        >
                          Read the {month.monthName} guide
                        </Link>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {month.tasks.length === 0 ? (
                      <p className="text-sm italic text-muted-foreground">
                        Nothing scheduled
                      </p>
                    ) : (
                      sections.map((section) => (
                        <div key={section.groupId} className="space-y-2">
                          <p className="text-[0.65rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                            {section.heading}
                          </p>
                          {section.tasks.map((mergedTask) => {
                            const task = mergedTask.task;
                            const isMerged = mergedTask.groups.length > 1;

                            return (
                              <article
                                key={`${task.id}-${mergedTask.groups.map((group) => group.group_id).join("-")}`}
                                className={`rounded-lg border border-border/60 border-l-4 p-4 ${
                                  isMerged
                                    ? "border-l-border bg-muted/30"
                                    : (GROUP_STYLES[task.group_id] ??
                                      "border-l-border bg-muted/30")
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <span
                                    aria-hidden="true"
                                    className={`mt-0.5 text-xl leading-none ${
                                      isMerged ? "flex gap-1" : ""
                                    }`}
                                  >
                                    {mergedTask.groups.map((group) => (
                                      <span key={group.group_id}>{group.group_icon}</span>
                                    ))}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-2">
                                    {isMerged && (
                                      <p className="text-xs text-muted-foreground">
                                        <span className="font-medium">Applies to:</span>{" "}
                                        {mergedTask.groups
                                          .map((group) => group.group_label)
                                          .join(", ")}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h3 className="font-medium text-foreground">
                                        {task.title}
                                      </h3>
                                      <Badge variant="outline">{task.care_type}</Badge>
                                      <span className="text-xs font-medium text-muted-foreground">
                                        {task.timeLabel}
                                      </span>
                                    </div>
                                    <p className="text-xs italic leading-relaxed text-muted-foreground">
                                      Trigger: {task.trigger}
                                    </p>
                                    <p className="text-sm leading-relaxed text-foreground/90">
                                      {task.desc}
                                    </p>
                                    {task.warning && (
                                      <p className="text-sm leading-relaxed text-red-700 dark:text-red-300">
                                        <span className="font-semibold">Warning:</span>{" "}
                                        {task.warning}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </section>
        </TabsContent>
        <TabsContent value="guide" className="mt-6">
          <MonthlyGuidePanel
            selectedMonth={selectedMonth}
            currentMonth={currentMonth}
            onMonthChange={(month) => changeCalendarView("guide", month)}
          />
        </TabsContent>
        <TabsContent value="roadmap" className="mt-6">
          <RoadmapPanel
            selectedStage={selectedStage}
            currentMonth={currentMonth}
            calendarHref={calendarHref}
            onStageChange={(stage) =>
              changeCalendarView("roadmap", selectedMonth, stage)
            }
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
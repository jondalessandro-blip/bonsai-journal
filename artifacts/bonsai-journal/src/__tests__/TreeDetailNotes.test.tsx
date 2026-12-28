import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import type { Tree } from "@workspace/api-client-react";

const { trees, updateTreeRequest, dormancyRequest, undoDormancyRequest } = vi.hoisted(() => ({
  trees: {} as Record<string, Tree>,
  updateTreeRequest: vi.fn(),
  dormancyRequest: vi.fn(),
  undoDormancyRequest: vi.fn(),
}));

vi.mock("@workspace/api-client-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/api-client-react")>();
  const { useQuery, useMutation } = await import("@tanstack/react-query");
  const unusedMutation = () => ({ mutate: vi.fn(), isPending: false });
  return {
    ...actual,
    listTrees: async () => Object.values(trees),
    useGetTree: (id: string) => useQuery({
      queryKey: ["/api/trees", id],
      queryFn: async () => ({ ...trees[id] }),
    }),
    useGetTreeTimeline: () => ({ data: [] }),
    useUpdateTree: () => useMutation({
      mutationFn: (input: { id: string; data: { notes: string } }) => updateTreeRequest(input),
    }),
    useSetTreesDormancyBulk: () => useMutation({
      mutationFn: (input: { data: { treeIds: string[]; dormant: boolean } }) => dormancyRequest(input),
    }),
    useUndoTreesDormancy: () => useMutation({
      mutationFn: (input: { data: { items: Array<Record<string, unknown>> } }) => undoDormancyRequest(input),
    }),
    useDeleteTree: unusedMutation,
    useUpdateTreeReminder: unusedMutation,
    useCreateTreeLog: unusedMutation,
    useUpdateTreeLog: unusedMutation,
    useDeleteTreeLog: unusedMutation,
    useDeleteTreeReminder: unusedMutation,
  };
});

vi.mock("@/components/CoverPhotoHero", () => ({
  CoverPhotoHero: ({
    treeId,
    serverCoverPosition,
  }: {
    treeId: string;
    serverCoverPosition?: Tree["coverPosition"];
  }) => (
    <div
      data-testid={`cover-position-${treeId}`}
      data-server-cover-position={JSON.stringify(serverCoverPosition ?? null)}
    />
  ),
}));
vi.mock("@/components/ProgressionGallery", () => ({ ProgressionGallery: () => null }));
vi.mock("@/components/TreeForm", () => ({ TreeForm: () => null }));
vi.mock("@/components/LogForm", () => ({ LogForm: () => null }));
vi.mock("@/components/ReminderForm", () => ({ ReminderForm: () => null }));
vi.mock("@/pages/NewTreePage", () => ({ buildTreePrefill: () => ({}) }));

import TreeDetailPage from "@/pages/TreeDetailPage";
import { Toaster } from "@/components/ui/toaster";

const overlayName = "Notes (Markdown supported) — full view";
const clients: QueryClient[] = [];
const intersectionObservers: MockIntersectionObserver[] = [];
const originalInnerWidth = window.innerWidth;

class MockIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin: string;
  readonly thresholds: ReadonlyArray<number>;
  private target: Element | null = null;

  constructor(
    private readonly callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.rootMargin = options?.rootMargin ?? "0px";
    this.thresholds = Array.isArray(options?.threshold)
      ? options.threshold
      : [options?.threshold ?? 0];
    intersectionObservers.push(this);
  }

  observe(target: Element) {
    this.target = target;
  }

  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] { return []; }

  setIntersecting(isIntersecting: boolean) {
    if (!this.target) throw new Error("No observed element");
    this.callback(
      [{ isIntersecting, target: this.target, intersectionRatio: Number(isIntersecting) } as IntersectionObserverEntry],
      this,
    );
  }
}

beforeEach(() => {
  intersectionObservers.length = 0;
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  localStorage.clear();
  trees["tree-1"] = {
    id: "tree-1",
    name: "Maple",
    notes: "Original maple notes",
    status: "Healthy",
    tags: [],
    isDormant: false,
    dormantSince: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
  trees["tree-2"] = { ...trees["tree-1"], id: "tree-2", name: "Elm", notes: "Elm notes" };
  updateTreeRequest.mockReset();
  updateTreeRequest.mockImplementation(async ({ id, data }: { id: string; data: { notes: string } }) => {
    trees[id] = { ...trees[id], ...data };
    return trees[id];
  });
  dormancyRequest.mockReset();
  dormancyRequest.mockImplementation(async ({ data }: { data: { treeIds: string[]; dormant: boolean } }) => {
    const [treeId] = data.treeIds;
    const current = trees[treeId];
    const resultDate = data.dormant ? "2026-11-23T12:00:00.000Z" : null;
    trees[treeId] = { ...current, isDormant: data.dormant, dormantSince: resultDate };
    return {
      updatedCount: 1,
      undoItems: [{
        treeId,
        logId: "aaaaaaaa-0000-0000-0000-000000000001",
        previousIsDormant: current.isDormant ?? false,
        previousDormantSince: current.dormantSince ?? null,
        resultingIsDormant: data.dormant,
        resultingDormantSince: resultDate,
        expectedUpdatedAt: "2026-11-23T12:00:00.000Z",
      }],
    };
  });
  undoDormancyRequest.mockReset();
  undoDormancyRequest.mockImplementation(async ({ data }: { data: { items: Array<Record<string, any>> } }) => {
    for (const item of data.items) {
      trees[item.treeId] = {
        ...trees[item.treeId],
        isDormant: item.previousIsDormant,
        dormantSince: item.previousDormantSince,
      };
    }
    return { restoredCount: data.items.length };
  });
});

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  Object.defineProperty(window, "innerWidth", { configurable: true, value: originalInnerWidth });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function renderTree(viewportWidth = originalInnerWidth) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: viewportWidth });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  clients.push(client);
  const invalidateQueries = vi.spyOn(client, "invalidateQueries");
  const routing = memoryLocation({ path: "/trees/tree-1", record: true });
  render(
    <QueryClientProvider client={client}>
      <Router hook={routing.hook}>
        <Route path="/trees/:id" component={TreeDetailPage} />
      </Router>
      <Toaster />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Expand notes to full screen" });
  return { client, invalidateQueries, routing };
}

async function editNotes(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Expand notes to full screen" }));
  await user.click(screen.getByRole("button", { name: "Edit notes" }));
  return screen.getByRole("textbox", { name: "Notes" });
}

describe("Tree detail expanded Notes editing", () => {
  it("removes the old local cover copy when opening a tree and passes its server position", async () => {
    const serverPosition = {
      x: 25,
      y: 75,
      zoom: 1.4,
      frame: "portrait" as const,
      fit: true,
    };
    trees["tree-1"] = { ...trees["tree-1"], coverPosition: serverPosition };
    localStorage.setItem(
      "bonsai-cover-tree-1",
      JSON.stringify({ x: 80, y: 20, zoom: 2.5 }),
    );

    await renderTree();

    expect(localStorage.getItem("bonsai-cover-tree-1")).toBeNull();
    expect(screen.getByTestId("cover-position-tree-1")).toHaveAttribute(
      "data-server-cover-position",
      JSON.stringify(serverPosition),
    );
  });

  it("places the dormancy action after Edit and shows its read-only status on mobile", async () => {
    const user = userEvent.setup();
    const { invalidateQueries } = await renderTree(390);
    const actionRow = screen.getByTestId("tree-action-row");
    const actionButtons = within(actionRow).getAllByRole("button");
    const statusRow = screen.getByText("Status", { selector: "dt" }).closest("div");
    const dormancyRow = screen.getByText("Dormancy", { selector: "dt" }).closest("div");
    expect(actionRow).toHaveClass("flex-wrap");
    expect(actionButtons[0]).toHaveTextContent("Edit");
    expect(actionButtons[1]).toHaveTextContent("Begin dormancy");
    expect(statusRow?.nextElementSibling).toBe(dormancyRow);
    expect(screen.getByRole("heading", { name: "Maple" }).parentElement)
      .not.toContainElement(screen.getByRole("button", { name: "Begin dormancy" }));
    expect(within(screen.getByTestId("row-dormancy-tree-1")).getByText("Active"))
      .toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Begin dormancy" }));
    await screen.findByRole("button", { name: "End dormancy" });
    expect(screen.getByTestId("badge-dormant-tree-1")).toBeInTheDocument();
    expect(within(screen.getByTestId("row-dormancy-tree-1")).getByText(/Dormant since/))
      .toBeInTheDocument();
    expect(screen.getByText("Dormancy started.")).toBeInTheDocument();
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["/api/trees", "tree-1", "timeline"] });

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Begin dormancy" })).toBeInTheDocument());
    expect(screen.queryByTestId("badge-dormant-tree-1")).toBeNull();
    expect(within(screen.getByTestId("row-dormancy-tree-1")).getByText("Active"))
      .toBeInTheDocument();
    expect(undoDormancyRequest.mock.calls[0][0]).toEqual({
      data: {
        items: [expect.objectContaining({
          treeId: "tree-1",
          previousIsDormant: false,
          previousDormantSince: null,
        })],
      },
    });
  });

  it("ends dormancy from the detail page and offers a matching Undo toast", async () => {
    const user = userEvent.setup();
    trees["tree-1"] = {
      ...trees["tree-1"],
      isDormant: true,
      dormantSince: "2026-11-01T00:00:00.000Z",
    };
    await renderTree();

    expect(screen.getByRole("button", { name: "End dormancy" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "End dormancy" }));
    await screen.findByRole("button", { name: "Begin dormancy" });
    expect(screen.queryByTestId("badge-dormant-tree-1")).toBeNull();
    expect(within(screen.getByTestId("row-dormancy-tree-1")).getByText("Active"))
      .toBeInTheDocument();
    expect(screen.getByText("Dormancy ended.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await screen.findByRole("button", { name: "End dormancy" });
    expect(within(screen.getByTestId("row-dormancy-tree-1")).getByText(/Dormant since/))
      .toBeInTheDocument();
  });

  it("does nothing when the dormancy toast closes without Undo", async () => {
    const user = userEvent.setup();
    await renderTree();

    await user.click(screen.getByRole("button", { name: "Begin dormancy" }));
    await screen.findByText("Dormancy started.");
    const closeButton = document.querySelector("[toast-close]");
    expect(closeButton).not.toBeNull();
    fireEvent.click(closeButton!);

    await waitFor(() => expect(screen.queryByText("Dormancy started.")).toBeNull());
    expect(screen.getByRole("button", { name: "End dormancy" })).toBeInTheDocument();
    expect(undoDormancyRequest).not.toHaveBeenCalled();
  });

  it("keeps sticky Previous and Next disabled states in sync with the original controls", async () => {
    await renderTree();
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());

    act(() => intersectionObservers[0].setIntersecting(false));

    const originalPrevious = screen.getByRole("button", { name: "Previous" });
    const originalNext = screen.getByRole("button", { name: "Next" });
    const stickyPrevious = screen.getByRole("button", { name: "Previous tree" });
    const stickyNext = screen.getByRole("button", { name: "Next tree" });
    expect(stickyPrevious.hasAttribute("disabled")).toBe(originalPrevious.hasAttribute("disabled"));
    expect(stickyNext.hasAttribute("disabled")).toBe(originalNext.hasAttribute("disabled"));
  });

  it("focuses the current notes and saves only notes, updating both views without closing", async () => {
    const user = userEvent.setup();
    const { client, invalidateQueries } = await renderTree();
    const textarea = await editNotes(user);
    expect(textarea).toHaveValue("Original maple notes");
    expect(textarea).toHaveFocus();
    expect(textarea).toHaveClass("text-base", "flex-1");

    fireEvent.change(textarea, { target: { value: "**Saved expanded notes**" } });
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Notes" })).toBeNull());
    expect(updateTreeRequest).toHaveBeenCalledWith({ id: "tree-1", data: { notes: "**Saved expanded notes**" } });
    const overlay = screen.getByRole("dialog", { name: overlayName });
    expect(within(overlay).getByText("Saved expanded notes").tagName).toBe("STRONG");
    expect(screen.getAllByText("Saved expanded notes")).toHaveLength(2);
    expect(client.getQueryData<Tree>(["/api/trees", "tree-1"])?.notes).toBe("**Saved expanded notes**");
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["/api/trees", "tree-1"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["/api/trees"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["/api/trees", "tree-1", "timeline"] });

    await user.click(within(overlay).getByRole("button", { name: "Close full-screen notes" }));
    expect(screen.queryByRole("dialog", { name: overlayName })).toBeNull();
    expect(screen.getByText("Saved expanded notes")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });

  it("discards edits on Cancel and Escape while leaving the overlay open", async () => {
    const user = userEvent.setup();
    await renderTree();
    const textarea = await editNotes(user);
    fireEvent.change(textarea, { target: { value: "Discard this draft" } });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog", { name: overlayName })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Notes" })).toBeNull();
    expect(document.body.style.overflow).toBe("hidden");

    await user.click(screen.getByRole("button", { name: "Edit notes" }));
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Original maple notes");
    await user.type(screen.getByRole("textbox", { name: "Notes" }), " unsaved");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: overlayName })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit notes" })).toBeInTheDocument();
    expect(updateTreeRequest).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: overlayName })).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("guards X with unsaved text, preserves it on prompt Cancel, and discards it on Discard", async () => {
    const user = userEvent.setup();
    await renderTree();
    const textarea = await editNotes(user);
    fireEvent.change(textarea, { target: { value: "Keep this draft" } });
    await user.click(screen.getByRole("button", { name: "Close full-screen notes" }));
    const guard = screen.getByRole("alertdialog", { name: "Unsaved changes" });
    await user.click(within(guard).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Keep this draft");

    await user.click(screen.getByRole("button", { name: "Close full-screen notes" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("dialog", { name: overlayName })).toBeNull();
    expect(screen.getByText("Original maple notes")).toBeInTheDocument();
    expect(updateTreeRequest).not.toHaveBeenCalled();

    expect(await editNotes(user)).toHaveValue("Original maple notes");
  });

  it("saves and closes through Save & Leave in the unsaved-changes prompt", async () => {
    const user = userEvent.setup();
    await renderTree();
    fireEvent.change(await editNotes(user), { target: { value: "Saved before closing" } });
    await user.click(screen.getByRole("button", { name: "Close full-screen notes" }));
    await user.click(screen.getByRole("button", { name: "Save & Leave" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: overlayName })).toBeNull());
    expect(screen.getByText("Saved before closing")).toBeInTheDocument();
    expect(updateTreeRequest).toHaveBeenCalledWith({ id: "tree-1", data: { notes: "Saved before closing" } });
  });

  it("sends an empty string to clear notes and closes the overlay and small panel", async () => {
    const user = userEvent.setup();
    const { client } = await renderTree();
    fireEvent.change(await editNotes(user), { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: overlayName })).toBeNull());
    expect(updateTreeRequest).toHaveBeenCalledWith({ id: "tree-1", data: { notes: "" } });
    expect(client.getQueryData<Tree>(["/api/trees", "tree-1"])?.notes).toBe("");
    expect(screen.queryByRole("button", { name: "Expand notes to full screen" })).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("shows a disabled busy Save and retains the draft after a failed save", async () => {
    const user = userEvent.setup();
    let rejectSave!: (error: Error) => void;
    updateTreeRequest.mockImplementationOnce(() => new Promise((_, reject) => { rejectSave = reject; }));
    await renderTree();
    const textarea = await editNotes(user);
    fireEvent.change(textarea, { target: { value: "Do not lose this text" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(textarea).toHaveAttribute("readonly");

    await act(async () => rejectSave(new Error("Network failure")));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your text is still here");
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Do not lose this text");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.getByRole("dialog", { name: overlayName })).toBeInTheDocument();
  });

  it("resets the editor when moving to another tree", async () => {
    const user = userEvent.setup();
    const { routing } = await renderTree();
    fireEvent.change(await editNotes(user), { target: { value: "Maple-only draft" } });
    act(() => routing.navigate("/trees/tree-2"));
    await screen.findByRole("heading", { name: "Elm", level: 1 });
    expect(screen.queryByRole("dialog", { name: overlayName })).toBeNull();
    expect(await editNotes(user)).toHaveValue("Elm notes");
    expect(updateTreeRequest).not.toHaveBeenCalled();
  });
});
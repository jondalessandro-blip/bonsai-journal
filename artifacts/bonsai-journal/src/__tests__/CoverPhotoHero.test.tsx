import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CoverPosition } from "@/lib/coverPosition";

const { photos, updateTreeMutation } = vi.hoisted(() => ({
  photos: [] as { photoUrl: string }[],
  updateTreeMutation: vi.fn(),
}));

const scrollIntoViewMock = vi.fn();
const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "scrollIntoView",
);

vi.mock("@workspace/api-client-react", () => ({
  useListTreePhotos: () => ({ data: photos }),
  useUpdateTree: () => ({ mutate: updateTreeMutation, isPending: false }),
}));

import { CoverPhotoHero } from "@/components/CoverPhotoHero";

function renderHero({
  treeId = "tree-1",
  serverPhotoUrl,
  serverCoverPosition,
}: {
  treeId?: string;
  serverPhotoUrl?: string | null;
  serverCoverPosition?: CoverPosition | null;
} = {}) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <CoverPhotoHero
        treeId={treeId}
        serverPhotoUrl={serverPhotoUrl}
        serverCoverPosition={serverCoverPosition}
      />
    </QueryClientProvider>,
  );
}

describe("CoverPhotoHero zoom controls", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoViewMock,
    });
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    if (originalScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  beforeEach(() => {
    localStorage.clear();
    photos.splice(0, photos.length, { photoUrl: "/cover.jpg" });
    updateTreeMutation.mockReset();
    scrollIntoViewMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("steps by 25 percent and disables zoom buttons at both ends", async () => {
    const user = userEvent.setup();
    renderHero();

    await user.click(screen.getByRole("button", { name: "Reposition" }));

    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    const zoomOut = screen.getByRole("button", { name: "Zoom out" });
    const readout = screen.getByTestId("text-cover-zoom");

    expect(readout).toHaveTextContent("100%");
    expect(zoomOut).toBeDisabled();

    await user.click(zoomIn);
    expect(readout).toHaveTextContent("125%");
    await user.click(zoomIn);
    expect(readout).toHaveTextContent("150%");

    for (let step = 0; step < 4; step += 1) {
      await user.click(zoomIn);
    }
    expect(readout).toHaveTextContent("250%");
    expect(zoomIn).toBeDisabled();

    await user.click(zoomOut);
    expect(readout).toHaveTextContent("225%");
    for (let step = 0; step < 5; step += 1) {
      await user.click(zoomOut);
    }
    expect(readout).toHaveTextContent("100%");
    expect(zoomOut).toBeDisabled();
  });

  it("uses server cover position instead of a stale localStorage copy", () => {
    localStorage.setItem(
      "bonsai-cover-tree-1",
      JSON.stringify({ x: 80, y: 20, zoom: 2.5 }),
    );
    renderHero({
      serverCoverPosition: { x: 30, y: 70, zoom: 0.75 },
    });

    const image = screen.getByRole("img", { name: "Cover photo" });
    expect(image).toHaveStyle({
      objectFit: "cover",
      objectPosition: "30% 70%",
      transform: "scale(1)",
    });
  });

  it("switches between portrait, landscape, and fit with accessible active states", async () => {
    const user = userEvent.setup();
    renderHero({
      serverCoverPosition: { x: 40, y: 60, zoom: 1.5 },
    });

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    const portraitButton = screen.getByRole("button", { name: "Portrait" });
    const landscapeButton = screen.getByRole("button", { name: "Landscape" });
    const fitButton = screen.getByRole("button", { name: "Fit whole photo" });

    expect(landscapeButton).toHaveAttribute("aria-pressed", "true");
    expect(portraitButton).toHaveAttribute("aria-pressed", "false");
    expect(fitButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("cover-photo-hero")).toHaveClass("aspect-[4/3]");

    await user.click(portraitButton);
    expect(portraitButton).toHaveAttribute("aria-pressed", "true");
    expect(fitButton).toHaveAttribute("aria-pressed", "false");
    const portraitHero = screen.getByTestId("cover-photo-hero");
    expect(portraitHero).toHaveClass("aspect-[3/4]");
    expect(portraitHero.style.width).toBe("min(100%, 56.25dvh, 525px)");
    expect(portraitHero.style.marginInline).toBe("auto");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "portrait");

    await user.click(fitButton);
    expect(fitButton).toHaveAttribute("aria-pressed", "true");
    expect(portraitButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("cover-photo-hero")).toHaveClass("aspect-[3/4]");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "fit");

    await user.click(fitButton);
    expect(fitButton).toHaveAttribute("aria-pressed", "false");
    expect(portraitButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "portrait");

    await user.click(landscapeButton);
    expect(landscapeButton).toHaveAttribute("aria-pressed", "true");
    const landscapeHero = screen.getByTestId("cover-photo-hero");
    expect(landscapeHero).toHaveClass("aspect-[4/3]");
    expect(landscapeHero.style.width).toBe("");
    expect(landscapeHero.style.marginInline).toBe("");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "landscape");
    expect(screen.getByRole("group", { name: "Cover display" })).toHaveClass("grid-cols-3");
  });

  it("keeps the portrait frame for the tree page cover", () => {
    renderHero({
      serverCoverPosition: {
        x: 35,
        y: 65,
        zoom: 1.5,
        frame: "portrait",
        fit: false,
      },
    });

    expect(screen.getByTestId("cover-photo-hero")).toHaveClass("aspect-[3/4]");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "portrait");
    expect(screen.getByTestId("cover-image-frame")).toBeInTheDocument();
    expect(screen.getByTestId("cover-image").querySelector('img[aria-hidden="true"]')).toBeInTheDocument();
  });

  it("applies touch-none only while repositioning with fit off", async () => {
    const user = userEvent.setup();
    renderHero();

    const photoLayer = screen.getByTestId("cover-image").parentElement!;
    expect(photoLayer).not.toHaveClass("touch-none");

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    expect(photoLayer).toHaveClass("touch-none");

    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));
    expect(photoLayer).not.toHaveClass("touch-none");
  });

  it("smoothly scrolls the editing controls into view when opening and changing frame", async () => {
    const user = userEvent.setup();
    renderHero();

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    expect(scrollIntoViewMock).toHaveBeenLastCalledWith({
      behavior: "smooth",
      block: "nearest",
    });

    scrollIntoViewMock.mockClear();
    await user.click(screen.getByRole("button", { name: "Portrait" }));
    expect(scrollIntoViewMock).toHaveBeenLastCalledWith({
      behavior: "smooth",
      block: "nearest",
    });

    scrollIntoViewMock.mockClear();
    await user.click(screen.getByRole("button", { name: "Landscape" }));
    expect(scrollIntoViewMock).toHaveBeenLastCalledWith({
      behavior: "smooth",
      block: "nearest",
    });

    scrollIntoViewMock.mockClear();
    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));
    expect(scrollIntoViewMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Landscape" }));
    expect(scrollIntoViewMock).toHaveBeenLastCalledWith({
      behavior: "smooth",
      block: "nearest",
    });
  });

  it("keeps every edit control below the photo without an editing scrim", async () => {
    const user = userEvent.setup();
    renderHero();

    await user.click(screen.getByRole("button", { name: "Reposition" }));

    const photo = screen.getByTestId("cover-photo-hero");
    const controls = screen.getByTestId("cover-position-controls");
    expect(photo).not.toContainElement(screen.getByRole("button", { name: "Portrait" }));
    expect(photo).not.toContainElement(screen.getByRole("button", { name: "Fit whole photo" }));
    expect(photo).not.toContainElement(screen.getByRole("button", { name: "Save Position" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Portrait" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Landscape" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Fit whole photo" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Zoom in" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: /Nebari/ }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Reset" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Cancel" }));
    expect(controls).toContainElement(screen.getByRole("button", { name: "Save Position" }));
    expect(screen.getByText("Drag to reposition").closest("div")).toHaveClass("absolute", "top-3");
    expect(photo.querySelector('[style*="linear-gradient"]')).toBeNull();
    expect(controls).toHaveClass("bg-card", "text-foreground");
  });

  it("disables dragging, zoom, and focus presets while fit is on", async () => {
    const user = userEvent.setup();
    renderHero({
      serverCoverPosition: {
        x: 35,
        y: 65,
        zoom: 1.5,
        frame: "portrait",
        fit: false,
      },
    });

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));

    expect(screen.queryByText("Drag to reposition")).toBeNull();
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
    expect(screen.getByTestId("slider-cover-zoom")).toHaveAttribute("data-disabled");
    expect(screen.getByRole("button", { name: /Nebari/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Apex/ })).toBeDisabled();

    const photoLayer = screen.getByTestId("cover-image").parentElement!;
    fireEvent.pointerDown(photoLayer, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(photoLayer, { pointerId: 1, clientX: 80, clientY: 90 });
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "fit");

    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeEnabled();
    expect(screen.getByText("Drag to reposition")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "35% 65%",
      transform: "scale(1.5)",
    });
  });

  it("scales pointer movement by the visible photo box in portrait and landscape", async () => {
    const user = userEvent.setup();
    const rect = (width: number, height: number) =>
      ({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: width,
        bottom: height,
        width,
        height,
        toJSON: () => ({}),
      }) as DOMRect;

    const portrait = renderHero({
      serverCoverPosition: {
        x: 50,
        y: 50,
        zoom: 1,
        frame: "portrait",
        fit: false,
      },
    });
    await user.click(screen.getByRole("button", { name: "Reposition" }));
    const portraitFrame = screen.getByTestId("cover-image-frame");
    vi.spyOn(portraitFrame, "getBoundingClientRect").mockReturnValue(rect(100, 200));
    const portraitLayer = screen.getByTestId("cover-image").parentElement!;
    Object.defineProperty(portraitLayer, "setPointerCapture", {
      configurable: true,
      value: vi.fn(),
    });
    fireEvent.pointerDown(portraitLayer, { pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(portraitLayer, { pointerId: 1, clientX: 10, clientY: 20 });
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "40% 40%",
    });
    portrait.unmount();

    renderHero({
      serverCoverPosition: {
        x: 50,
        y: 50,
        zoom: 1,
        frame: "landscape",
        fit: false,
      },
    });
    await user.click(screen.getByRole("button", { name: "Reposition" }));
    const landscapeLayer = screen.getByTestId("cover-image").parentElement!;
    vi.spyOn(landscapeLayer, "getBoundingClientRect").mockReturnValue(rect(400, 300));
    Object.defineProperty(landscapeLayer, "setPointerCapture", {
      configurable: true,
      value: vi.fn(),
    });
    fireEvent.pointerDown(landscapeLayer, { pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(landscapeLayer, { pointerId: 1, clientX: 40, clientY: 30 });
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "40% 40%",
    });
  });

  it("keeps landscape full width and limits portrait width", () => {
    const landscape = renderHero({
      serverCoverPosition: { x: 50, y: 50, zoom: 1 },
    });
    const landscapeHero = screen.getByTestId("cover-photo-hero");
    expect(landscapeHero).toHaveClass("aspect-[4/3]");
    expect(landscapeHero.style.width).toBe("");
    expect(landscapeHero.style.marginInline).toBe("");
    landscape.unmount();

    renderHero({
      serverCoverPosition: {
        x: 50,
        y: 50,
        zoom: 1,
        frame: "portrait",
        fit: true,
      },
    });
    const portraitHero = screen.getByTestId("cover-photo-hero");
    expect(portraitHero).toHaveClass("aspect-[3/4]");
    expect(portraitHero.style.width).toBe("min(100%, 56.25dvh, 525px)");
    expect(portraitHero.style.marginInline).toBe("auto");
    expect(portraitHero.style.maxHeight).toBe("");
  });

  it("keeps server position changes out of the active editor and applies them after cancel", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const renderWithPosition = (position: CoverPosition) => (
      <QueryClientProvider client={queryClient}>
        <CoverPhotoHero treeId="tree-1" serverCoverPosition={position} />
      </QueryClientProvider>
    );
    const view = render(renderWithPosition({ x: 20, y: 30, zoom: 1 }));

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    view.rerender(renderWithPosition({ x: 75, y: 60, zoom: 1.5 }));
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "20% 30%",
      transform: "scale(1)",
    });

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "75% 60%",
      transform: "scale(1.5)",
    });

    view.rerender(renderWithPosition({ x: 10, y: 15, zoom: 1.75 }));
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "10% 15%",
      transform: "scale(1.75)",
    });
  });

  it("restores frame, fit, position, and zoom when Cancel is pressed", async () => {
    const user = userEvent.setup();
    renderHero({
      serverCoverPosition: {
        x: 25,
        y: 70,
        zoom: 1.5,
        frame: "portrait",
        fit: true,
      },
    });

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Landscape" }));
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByTestId("cover-photo-hero")).toHaveClass("aspect-[3/4]");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "fit");

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));
    expect(screen.getByRole("button", { name: "Portrait" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "25% 70%",
      transform: "scale(1.5)",
    });
  });

  it("resets position and zoom, turns fit off, and keeps the current frame", async () => {
    const user = userEvent.setup();
    renderHero({
      serverCoverPosition: {
        x: 12,
        y: 82,
        zoom: 2,
        frame: "portrait",
        fit: true,
      },
    });

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Reset" }));

    expect(screen.getByTestId("cover-photo-hero")).toHaveClass("aspect-[3/4]");
    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "portrait");
    expect(screen.getByRole("button", { name: "Portrait" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Fit whole photo" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("text-cover-zoom")).toHaveTextContent("100%");
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectPosition: "50% 50%",
      transform: "scale(1)",
    });
  });

  it("saves x, y, zoom, frame, and fit together and closes after success", async () => {
    const user = userEvent.setup();
    let onSuccess: ((tree: unknown) => void) | undefined;
    updateTreeMutation.mockImplementation(
      (_input: unknown, options: { onSuccess?: (tree: unknown) => void }) => {
        onSuccess = options.onSuccess;
      },
    );
    const existingPosition: CoverPosition = {
      x: 40,
      y: 60,
      zoom: 1,
      frame: "landscape",
      fit: false,
    };
    renderHero({ serverCoverPosition: existingPosition });

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Portrait" }));
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: "Fit whole photo" }));
    await user.click(screen.getByRole("button", { name: "Save Position" }));

    const savedPosition = {
      ...existingPosition,
      zoom: 1.25,
      frame: "portrait" as const,
      fit: true,
    };
    expect(updateTreeMutation).toHaveBeenCalledWith(
      {
        id: "tree-1",
        data: {
          coverPosition: savedPosition,
          photoUrl: "/cover.jpg",
        },
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(screen.getByRole("button", { name: "Save Position" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reposition" })).toBeNull();

    act(() => onSuccess?.({ coverPosition: savedPosition }));
    expect(await screen.findByRole("button", { name: "Reposition" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cover photo" })).toHaveStyle({
      objectFit: "contain",
      transform: "none",
    });
  });

  it("keeps the draft and editor open and shows an error when saving fails", async () => {
    const user = userEvent.setup();
    let onError: (() => void) | undefined;
    updateTreeMutation.mockImplementation(
      (_input: unknown, options: { onError?: () => void }) => {
        onError = options.onError;
      },
    );
    renderHero();

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: "Save Position" }));
    act(() => onError?.());

    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t save position. Try again.");
    expect(screen.getByTestId("text-cover-zoom")).toHaveTextContent("125%");
    expect(screen.getByRole("button", { name: "Save Position" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reposition" })).toBeNull();
  });
});

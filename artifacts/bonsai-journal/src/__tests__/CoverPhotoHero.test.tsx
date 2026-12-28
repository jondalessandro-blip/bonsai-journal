import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CoverPosition } from "@/lib/coverPosition";

const { photos, updateTreeMutation } = vi.hoisted(() => ({
  photos: [] as { photoUrl: string }[],
  updateTreeMutation: vi.fn(),
}));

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
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    localStorage.clear();
    photos.splice(0, photos.length, { photoUrl: "/cover.jpg" });
    updateTreeMutation.mockReset();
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

  it("keeps landscape hero dimensions and caps portrait hero height", () => {
    const landscape = renderHero({
      serverCoverPosition: { x: 50, y: 50, zoom: 1 },
    });
    const landscapeHero = screen.getByTestId("cover-photo-hero");
    expect(landscapeHero).toHaveClass("aspect-[4/3]");
    expect(landscapeHero.style.maxHeight).toBe("");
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
    expect(portraitHero.style.maxHeight).toBe("min(75dvh, 700px)");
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

  it("keeps the editor open while saving and preserves frame and fit on success", async () => {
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
      frame: "portrait",
      fit: true,
    };
    renderHero({ serverCoverPosition: existingPosition });

    await user.click(screen.getByRole("button", { name: "Reposition" }));
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: "Save Position" }));

    const savedPosition = { ...existingPosition, zoom: 1.25 };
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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const transformHarness = vi.hoisted(() => ({
  onTransform: null as null | ((ref: unknown, state: { scale: number; positionX: number; positionY: number }) => void),
  state: { scale: 1, positionX: 0, positionY: 0 },
  setTransformCalls: [] as Array<[number, number, number, number]>,
  resetTransformCalls: [] as number[],
}));

vi.mock("react-zoom-pan-pinch", () => ({
  TransformWrapper: ({
    children,
    panning,
    onTransform,
    ref,
    doubleClick,
  }: {
    children: (controls: { zoomIn: () => void; zoomOut: () => void }) => React.ReactNode;
    panning: { disabled: boolean };
    onTransform: (ref: unknown, state: { scale: number; positionX: number; positionY: number }) => void;
    ref?: (ref: unknown) => void;
    doubleClick: { disabled?: boolean };
  }) => {
    transformHarness.onTransform = onTransform;
    const instance = {
      get state() {
        return transformHarness.state;
      },
      setTransform: (positionX: number, positionY: number, scale: number, animationTime: number) => {
        transformHarness.setTransformCalls.push([positionX, positionY, scale, animationTime]);
        transformHarness.state = { scale, positionX, positionY };
        onTransform(instance, transformHarness.state);
      },
      resetTransform: (animationTime: number) => {
        transformHarness.resetTransformCalls.push(animationTime);
        transformHarness.state = { scale: 1, positionX: 0, positionY: 0 };
        onTransform(instance, transformHarness.state);
      },
    };
    ref?.(instance);
    return (
      <div
        data-testid="transform-wrapper"
        data-panning-disabled={String(panning.disabled)}
        data-double-click-disabled={String(doubleClick.disabled)}
      >
        {children({
          zoomIn: vi.fn(),
          zoomOut: vi.fn(),
        })}
      </div>
    );
  },
  TransformComponent: ({ children, wrapperStyle, contentStyle }: {
    children: React.ReactNode;
    wrapperStyle: React.CSSProperties;
    contentStyle: React.CSSProperties;
  }) => <div data-testid="zoom-window" style={wrapperStyle}><div data-testid="zoom-content" style={contentStyle}>{children}</div></div>,
}));

import { Lightbox } from "@/components/Lightbox";

describe("Lightbox photo notes", () => {
  const onClose = vi.fn();
  const onPrev = vi.fn();
  const onNext = vi.fn();
  const onSaveNote = vi.fn<(_: string) => Promise<void>>().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    onSaveNote.mockResolvedValue(undefined);
    transformHarness.onTransform = null;
    transformHarness.state = { scale: 1, positionX: 0, positionY: 0 };
    transformHarness.setTransformCalls = [];
    transformHarness.resetTransformCalls = [];
  });

  function renderLightbox(
    note: string | null = null,
    { hasPrev = true, hasNext = true }: { hasPrev?: boolean; hasNext?: boolean } = {},
  ) {
    return render(
      <Lightbox
        src="https://example.com/tree.jpg"
        alt="A bonsai"
        onClose={onClose}
        onPrev={onPrev}
        onNext={onNext}
        hasPrev={hasPrev}
        hasNext={hasNext}
        note={note}
        onSaveNote={onSaveNote}
      />,
    );
  }

  function setPhotoBounds(left = 0, width = 1200, top = 0, height = 800) {
    const image = screen.getByRole("img");
    Object.defineProperties(image, {
      naturalWidth: { configurable: true, value: 400 },
      naturalHeight: { configurable: true, value: 800 },
    });
    vi.spyOn(image, "getBoundingClientRect").mockReturnValue({
      left, top, width, height, right: left + width, bottom: top + height,
      x: left, y: top, toJSON: () => ({}),
    });
    return image;
  }

  function dispatchTouch(
    type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
    target: Element,
    touches: Array<{ clientX: number; clientY: number }>,
    changedTouches = touches,
  ) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      touches: { value: touches },
      changedTouches: { value: changedTouches },
    });
    fireEvent(target, event);
    return event;
  }

  function tap(point: { clientX: number; clientY: number }) {
    const target = screen.getByTestId("zoom-window");
    dispatchTouch("touchstart", target, [point]);
    return dispatchTouch("touchend", target, [], [point]);
  }

  function swipe(
    start: { clientX: number; clientY: number },
    end: { clientX: number; clientY: number },
    { hasSecondFinger = false }: { hasSecondFinger?: boolean } = {},
  ) {
    const target = screen.getByTestId("zoom-window");
    dispatchTouch("touchstart", target, [start]);
    if (hasSecondFinger) {
      const secondFinger = { clientX: start.clientX + 10, clientY: start.clientY };
      dispatchTouch("touchstart", target, [start, secondFinger]);
      dispatchTouch("touchmove", target, [end, secondFinger]);
      dispatchTouch("touchend", target, [secondFinger], [end]);
      dispatchTouch("touchend", target, [], [secondFinger]);
    } else {
      dispatchTouch("touchmove", target, [end]);
      dispatchTouch("touchend", target, [], [end]);
    }
  }

  function setScale(scale: number) {
    act(() => {
      transformHarness.state = { ...transformHarness.state, scale };
      transformHarness.onTransform?.({}, transformHarness.state);
    });
  }

  function setTransformState(scale: number, positionX: number, positionY: number) {
    act(() => {
      transformHarness.state = { scale, positionX, positionY };
      transformHarness.onTransform?.({}, transformHarness.state);
    });
  }

  it("disables panning at normal size and enables it only above 1.01 scale", () => {
    renderLightbox();
    expect(screen.getByTestId("transform-wrapper")).toHaveAttribute("data-panning-disabled", "true");

    setScale(1.01);
    expect(screen.getByTestId("transform-wrapper")).toHaveAttribute("data-panning-disabled", "true");

    setScale(1.02);
    expect(screen.getByTestId("transform-wrapper")).toHaveAttribute("data-panning-disabled", "false");

    setScale(1);
    expect(screen.getByTestId("transform-wrapper")).toHaveAttribute("data-panning-disabled", "true");
  });

  it("zooms to 2.5 around a double-tapped point and prevents the simulated click", () => {
    vi.useFakeTimers();
    renderLightbox();
    setTransformState(0.8, -20, 10);

    tap({ clientX: 100, clientY: 200 });
    act(() => vi.advanceTimersByTime(120));
    const secondTap = tap({ clientX: 100, clientY: 200 });

    expect(secondTap.defaultPrevented).toBe(true);
    expect(transformHarness.setTransformCalls).toEqual([[-275, -393.75, 2.5, 200]]);
    expect(transformHarness.resetTransformCalls).toEqual([]);
    expect(onNext).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("returns to normal size on a double tap while zoomed and allows swiping afterward", () => {
    vi.useFakeTimers();
    renderLightbox();
    setTransformState(2, -120, -80);

    tap({ clientX: 100, clientY: 200 });
    act(() => vi.advanceTimersByTime(100));
    tap({ clientX: 100, clientY: 200 });

    expect(transformHarness.resetTransformCalls).toEqual([200]);
    expect(screen.getByTestId("transform-wrapper")).toHaveAttribute("data-panning-disabled", "true");
    swipe({ clientX: 240, clientY: 300 }, { clientX: 170, clientY: 300 });
    expect(onNext).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("does not zoom when the taps finish more than 350 milliseconds apart", () => {
    vi.useFakeTimers();
    renderLightbox();

    tap({ clientX: 100, clientY: 200 });
    act(() => vi.advanceTimersByTime(351));
    tap({ clientX: 100, clientY: 200 });

    expect(transformHarness.setTransformCalls).toEqual([]);
    expect(transformHarness.resetTransformCalls).toEqual([]);
    vi.useRealTimers();
  });

  it("uses the same zoom toggle for mouse double-clicks and ignores buttons", () => {
    renderLightbox();
    const image = setPhotoBounds();
    fireEvent.doubleClick(image, { clientX: 100, clientY: 200 });

    expect(transformHarness.setTransformCalls).toEqual([[-150, -300, 2.5, 200]]);
    fireEvent.doubleClick(screen.getByRole("button", { name: "Zoom in" }), {
      clientX: 100,
      clientY: 200,
    });
    expect(transformHarness.setTransformCalls).toHaveLength(1);
    expect(screen.getByTestId("transform-wrapper")).toHaveAttribute("data-double-click-disabled", "true");
  });

  it("moves to the next photo on a left swipe without closing the viewer", () => {
    renderLightbox();
    const image = setPhotoBounds();
    swipe({ clientX: 240, clientY: 300 }, { clientX: 170, clientY: 310 });
    fireEvent.click(image, { clientX: 100, clientY: 400 });

    expect(onNext).toHaveBeenCalledOnce();
    expect(onPrev).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("moves to the previous photo on a right swipe", () => {
    renderLightbox();
    swipe({ clientX: 170, clientY: 300 }, { clientX: 240, clientY: 310 });

    expect(onPrev).toHaveBeenCalledOnce();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("does nothing when swiping past the first or last photo", () => {
    const firstPhoto = renderLightbox(null, { hasPrev: false, hasNext: true });
    swipe({ clientX: 170, clientY: 300 }, { clientX: 240, clientY: 300 });
    expect(onPrev).not.toHaveBeenCalled();
    firstPhoto.unmount();

    renderLightbox(null, { hasPrev: true, hasNext: false });
    swipe({ clientX: 240, clientY: 300 }, { clientX: 170, clientY: 300 });
    expect(onNext).not.toHaveBeenCalled();
  });

  it("ignores a swipe shorter than 50 pixels", () => {
    renderLightbox();
    swipe({ clientX: 200, clientY: 300 }, { clientX: 155, clientY: 300 });

    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("ignores a mostly vertical swipe", () => {
    renderLightbox();
    swipe({ clientX: 200, clientY: 300 }, { clientX: 270, clientY: 400 });

    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("cancels a swipe when a second finger touches", () => {
    renderLightbox();
    swipe(
      { clientX: 240, clientY: 300 },
      { clientX: 160, clientY: 300 },
      { hasSecondFinger: true },
    );

    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("does not navigate from mouse movement or a touch that starts on a button or note panel", () => {
    renderLightbox("A saved note");
    const zoomWindow = screen.getByTestId("zoom-window");
    fireEvent(zoomWindow, new MouseEvent("pointerdown", {
      bubbles: true,
      clientX: 240,
      clientY: 300,
      buttons: 1,
    }));
    fireEvent(zoomWindow, new MouseEvent("pointermove", {
      bubbles: true,
      clientX: 160,
      clientY: 300,
      buttons: 1,
    }));
    fireEvent(zoomWindow, new MouseEvent("pointerup", { bubbles: true }));

    const button = screen.getByRole("button", { name: "Zoom in" });
    dispatchTouch("touchstart", button, [{ clientX: 240, clientY: 300 }]);
    dispatchTouch("touchmove", button, [{ clientX: 160, clientY: 300 }]);
    dispatchTouch("touchend", button, [], [{ clientX: 160, clientY: 300 }]);
    const notePanel = screen.getByRole("region", { name: "Photo note" });
    dispatchTouch("touchstart", notePanel, [{ clientX: 240, clientY: 300 }]);
    dispatchTouch("touchmove", notePanel, [{ clientX: 160, clientY: 300 }]);
    dispatchTouch("touchend", notePanel, [], [{ clientX: 160, clientY: 300 }]);

    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("does not change photos when the touch starts zoomed in", () => {
    renderLightbox();
    setScale(2);
    swipe({ clientX: 240, clientY: 300 }, { clientX: 160, clientY: 300 });

    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("ignores swipes while editing a photo note", async () => {
    const user = userEvent.setup();
    renderLightbox();
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    swipe({ clientX: 240, clientY: 300 }, { clientX: 160, clientY: 300 });

    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("uses a full-screen zoom window and enlarges the contained photo to fit", () => {
    renderLightbox();
    expect(screen.getByTestId("zoom-window").style.width).toBe("100vw");
    expect(screen.getByTestId("zoom-window").style.height).toBe("100dvh");
    expect(screen.getByTestId("zoom-content")).toHaveStyle({
      width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
    });
    const image = screen.getByRole("img");
    expect(image).toHaveStyle({ width: "100%", height: "100%", objectFit: "contain" });
    expect(image.style.maxWidth).toBe("");
    expect(image.style.maxHeight).toBe("");
  });

  it("shows a high-contrast Close pill without changing its accessible name", () => {
    renderLightbox();
    const closeButton = screen.getByRole("button", { name: "Close" });

    expect(closeButton).toHaveTextContent("Close");
    expect(closeButton).toHaveClass("bg-black/90", "border", "rounded-full");
  });

  it("closes on contain gutters but not on the visible photo or zoom buttons", () => {
    renderLightbox();
    const image = setPhotoBounds();
    fireEvent.click(image, { clientX: 600, clientY: 400 });
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(image, { clientX: 100, clientY: 400 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("hit-tests the zoomed and panned photo rather than its initial edges", () => {
    renderLightbox();
    const image = setPhotoBounds(-600, 2400, -400, 1600);
    fireEvent.click(image, { clientX: 300, clientY: 400 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(image, { clientX: 100, clientY: 400 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not dismiss after dragging into a gutter", () => {
    renderLightbox();
    const image = setPhotoBounds();
    // jsdom does not provide PointerEvent; MouseEvent supplies its coordinates.
    fireEvent(image, new MouseEvent("pointerdown", { bubbles: true, clientX: 600, clientY: 400, buttons: 1 }));
    fireEvent(image, new MouseEvent("pointermove", { bubbles: true, clientX: 100, clientY: 400, buttons: 1 }));
    fireEvent.click(image, { clientX: 100, clientY: 400 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("saves an edited note before dismissing through a gutter", async () => {
    const user = userEvent.setup();
    renderLightbox();
    const image = setPhotoBounds();
    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByRole("textbox", { name: "Photo note" }), "Before closing");
    fireEvent.click(image, { clientX: 100, clientY: 400 });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onSaveNote).toHaveBeenCalledWith("Before closing");
  });

  it("lets textarea arrow keys edit text and Escape cancel without closing", async () => {
    const user = userEvent.setup();
    renderLightbox();

    await user.click(screen.getByRole("button", { name: "Add a note" }));
    const textarea = screen.getByRole("textbox", { name: "Photo note" });
    await user.type(textarea, "bonsai");
    await user.keyboard("{ArrowLeft}x");

    expect(textarea).toHaveValue("bonsaxi");
    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaveNote).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Add a note" })).toBeInTheDocument();
  });

  it("saves a changed note before moving to another photo", async () => {
    const user = userEvent.setup();
    let releaseSave!: () => void;
    onSaveNote.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          releaseSave = resolve;
        }),
    );
    renderLightbox();

    await user.click(screen.getByRole("button", { name: "Add a note" }));
    await user.type(screen.getByRole("textbox", { name: "Photo note" }), "Spring growth");
    await user.click(screen.getByRole("button", { name: "Next photo" }));

    await waitFor(() => expect(onSaveNote).toHaveBeenCalledWith("Spring growth"));
    expect(onNext).not.toHaveBeenCalled();
    releaseSave();
    await waitFor(() => expect(onNext).toHaveBeenCalledOnce());
  });

  it("keeps the draft and reports an error when the save fails", async () => {
    const user = userEvent.setup();
    onSaveNote.mockRejectedValue(new Error("Network failure"));
    renderLightbox();

    await user.click(screen.getByRole("button", { name: "Add a note" }));
    const textarea = screen.getByRole("textbox", { name: "Photo note" });
    await user.type(textarea, "Keep this draft");
    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your text is still here",
    );
    expect(screen.getByRole("textbox", { name: "Photo note" })).toHaveValue(
      "Keep this draft",
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("clears a note when saving a blank draft and enforces the character limit", async () => {
    const user = userEvent.setup();
    renderLightbox("Old note");

    await user.click(screen.getByRole("button", { name: "Edit note" }));
    const textarea = screen.getByRole("textbox", { name: "Photo note" });
    expect(textarea).toHaveAttribute("maxLength", "500");
    fireEvent.change(textarea, { target: { value: " ".repeat(500) } });
    expect(screen.getByText("500/500")).toBeInTheDocument();
    fireEvent.change(textarea, { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaveNote).toHaveBeenCalledWith(""));
  });

  it("does not close when the note panel is clicked", async () => {
    const user = userEvent.setup();
    renderLightbox();

    await user.click(screen.getByRole("button", { name: "Add a note" }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByText("Add a note").closest("section")!);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the original lightbox layout when note controls are omitted", () => {
    render(
      <Lightbox
        src="https://example.com/tree.jpg"
        onClose={onClose}
        onPrev={onPrev}
        onNext={onNext}
        hasPrev={false}
        hasNext={false}
      />,
    );

    expect(screen.queryByRole("region", { name: "Photo note" })).toBeNull();
    expect(screen.getByRole("button", { name: "Zoom in" }).parentElement).toHaveClass("bottom-6");
  });
});
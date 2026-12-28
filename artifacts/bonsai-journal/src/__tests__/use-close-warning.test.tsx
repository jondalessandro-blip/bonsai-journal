import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { isStandaloneDisplayMode, useCloseWarning } from "@/hooks/use-close-warning";

function beforeUnloadEvent() {
  const event = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent;
  Object.defineProperty(event, "returnValue", {
    configurable: true,
    writable: true,
    value: "not-set",
  });
  return event;
}

describe("useCloseWarning", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("warns while a full-screen view is open in standalone display mode", () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    const { unmount } = renderHook(({ open }) => {
      useCloseWarning(isStandaloneDisplayMode() && open);
    }, { initialProps: { open: true } });

    const event = beforeUnloadEvent();
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(event.returnValue).toBe("");
    unmount();
  });

  it("does not warn in a normal browser tab", () => {
    const { unmount } = renderHook(({ open }) => {
      useCloseWarning(isStandaloneDisplayMode() && open);
    }, { initialProps: { open: true } });

    const event = beforeUnloadEvent();
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    unmount();
  });

  it("removes the warning when the full-screen view closes", () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    const { rerender, unmount } = renderHook(({ open }) => {
      useCloseWarning(isStandaloneDisplayMode() && open);
    }, { initialProps: { open: true } });

    const openEvent = beforeUnloadEvent();
    window.dispatchEvent(openEvent);
    expect(openEvent.defaultPrevented).toBe(true);

    rerender({ open: false });
    const closedEvent = beforeUnloadEvent();
    window.dispatchEvent(closedEvent);
    expect(closedEvent.defaultPrevented).toBe(false);
    unmount();
  });
});

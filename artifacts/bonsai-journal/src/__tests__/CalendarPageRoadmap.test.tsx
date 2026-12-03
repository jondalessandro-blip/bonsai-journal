import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { listTrees } from "@workspace/api-client-react";
import CalendarPage from "@/pages/CalendarPage";

vi.mock("@workspace/api-client-react", () => ({
  listTrees: vi.fn(),
}));

function renderCalendar(path: string) {
  const routing = memoryLocation({ path, record: true });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Router hook={routing.hook}>
        <CalendarPage />
      </Router>
    </QueryClientProvider>,
  );
  return routing;
}

beforeEach(() => {
  vi.mocked(listTrees).mockResolvedValue(
    [
      { stage: "Establishment" },
      { stage: "Ramification & Refinement" },
    ] as never,
  );
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Care Calendar roadmap tab", () => {
  it("opens the selected stage from the URL and updates stage selection in the URL", async () => {
    const user = userEvent.setup();
    const routing = renderCalendar("/calendar?tab=roadmap&stage=3");

    expect(screen.getByRole("tab", { name: "Roadmap" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText(
      "The long view of growing a bonsai, in four stages. Every tree moves at its own pace, so use this as a guide to where your tree is and what comes next.",
    )).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Primary Branch Development" })).not.toHaveLength(0);

    await user.click(screen.getByRole("button", {
      name: "Stage 4 of 4: Ramification & Refinement",
    }));

    const params = new URLSearchParams(routing.history![0].split("?")[1]);
    expect(params.get("tab")).toBe("roadmap");
    expect(params.get("stage")).toBe("4");
  });

  it("shows active-tree stage counts and encodes the ampersand in collection links", async () => {
    const user = userEvent.setup();
    renderCalendar("/calendar?tab=roadmap");

    await waitFor(() => {
      expect(screen.getAllByText("1 of your trees")).not.toHaveLength(0);
    });
    const initialLinks = screen.getAllByRole("link", { name: "View my trees in this stage" });
    expect(initialLinks.length).toBeGreaterThan(0);
    expect(initialLinks.every((link) => link.getAttribute("href") === "/?stage=Establishment&roadmap=1")).toBe(true);

    await user.click(screen.getByRole("button", {
      name: "Stage 4 of 4: Ramification & Refinement",
    }));
    const refinementLinks = screen.getAllByRole("link", { name: "View my trees in this stage" });
    expect(refinementLinks.length).toBeGreaterThan(0);
    expect(refinementLinks.every((link) =>
      link.getAttribute("href") === "/?stage=Ramification%20%26%20Refinement&roadmap=4",
    )).toBe(true);
    expect(listTrees).toHaveBeenCalledWith({ limit: 200, offset: 0 });
  });
});

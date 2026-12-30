import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HelpPage from "@/pages/HelpPage";

const expectedGroups = [
  {
    title: "Getting started",
    sections: [
      "What this app is for",
      "Adding a tree",
      "The Species field",
      "Plant Another Tree and Add Duplicate Tree",
      "Installing the app on your phone or computer",
    ],
  },
  {
    title: "Your collection",
    sections: [
      "Your Collection page",
      "Filtering your collection",
      "Selecting multiple trees at once",
      "Tags",
      "Your stats",
    ],
  },
  {
    title: "Each tree",
    sections: [
      "A tree's detail page",
      "Notes on a tree",
      "The Care Journal",
      "Dormancy",
      "Archiving a tree",
      "Deleting a tree",
    ],
  },
  {
    title: "Photos",
    sections: [
      "Adding a photo",
      "Viewing your progress photos",
      "Choosing and framing a cover photo",
    ],
  },
  {
    title: "Care and reminders",
    sections: [
      "Logging care",
      "Setting reminders",
      "Completing a scheduled task",
      "Completing many scheduled tasks at once",
      "Notifications",
    ],
  },
  {
    title: "Care guides",
    sections: ["The Care Calendar", "The Monthly Guide", "The Roadmap"],
  },
  {
    title: "Updates and feedback",
    sections: ["Updates and closing the app", "If something looks off"],
  },
];

const expectedSectionTitles = expectedGroups.flatMap((group) => group.sections);
const toSectionId = (title: string) =>
  title.toLowerCase().replaceAll("'", "").replaceAll(" ", "-");

describe("HelpPage", () => {
  it("explains that clearing data or reinstalling turns notifications off", () => {
    render(<HelpPage />);

    expect(
      screen.getByText(
        "Clearing your browsing data or reinstalling the app turns notifications off on that device, so switch them back on afterwards.",
      ),
    ).toBeInTheDocument();
  });

  it("shows every section once and matches the requested group order", () => {
    render(<HelpPage />);

    const sections = Array.from(document.querySelectorAll("section[id]"));
    expect(sections).toHaveLength(29);
    expect(
      sections.map((section) => section.querySelector("h3")?.textContent),
    ).toEqual(expectedSectionTitles);
    expect(new Set(sections.map((section) => section.id)).size).toBe(29);

    const contents = screen.getByRole("navigation", { name: "Help contents" });
    const links = Array.from(contents.querySelectorAll<HTMLAnchorElement>("a[href]"));
    expect(links).toHaveLength(29);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      expectedSectionTitles.map((title) => `#${toSectionId(title)}`),
    );
    for (const link of links) {
      const id = link.getAttribute("href")!.slice(1);
      expect(document.getElementById(id)?.tagName).toBe("SECTION");
    }

    expect(
      Array.from(contents.querySelectorAll("summary"), (summary) => summary.textContent),
    ).toEqual(expectedGroups.map((group) => group.title));
    expect(
      screen.getAllByTestId("help-page-group-title").map((title) => title.textContent),
    ).toEqual(expectedGroups.map((group) => group.title));

    const coverHelp = screen
      .getByRole("heading", { name: "Choosing and framing a cover photo" })
      .closest("section");
    expect(coverHelp).toHaveTextContent("Portrait");
    expect(coverHelp).toHaveTextContent("Landscape");
    expect(coverHelp).toHaveTextContent("Fit whole photo");

    const selectionHelp = screen
      .getByRole("heading", { name: "Selecting multiple trees at once" })
      .closest("section");
    expect(selectionHelp).toHaveTextContent("Schedule Care");
  });

  it("opens contents groups at 640 pixels and closes them below that width", () => {
    const originalWidth = window.innerWidth;
    const setWidth = (width: number) => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: width,
      });
    };

    setWidth(639);
    const view = render(<HelpPage />);
    const contents = screen.getByRole("navigation", { name: "Help contents" });

    try {
      expect(
        Array.from(contents.querySelectorAll("details")).every((group) => !group.open),
      ).toBe(true);

      setWidth(640);
      fireEvent(window, new Event("resize"));
      expect(
        Array.from(contents.querySelectorAll("details")).every((group) => group.open),
      ).toBe(true);
    } finally {
      view.unmount();
      setWidth(originalWidth);
    }
  });

  it("scrolls to a section named in the initial URL fragment", async () => {
    const originalUrl = `${window.location.pathname}${window.location.search}`;
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    window.history.replaceState(null, "", `${originalUrl}#the-roadmap`);

    try {
      render(<HelpPage />);
      await waitFor(() => {
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
      });
    } finally {
      window.history.replaceState(null, "", originalUrl);
      if (originalScrollIntoView) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
          configurable: true,
          value: originalScrollIntoView,
        });
      } else {
        delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
      }
    }
  });
});

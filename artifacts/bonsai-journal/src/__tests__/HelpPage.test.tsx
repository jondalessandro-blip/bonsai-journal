import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import HelpPage from "@/pages/HelpPage";

describe("HelpPage", () => {
  it("shows the requested help sections and selection action", () => {
    render(<HelpPage />);

    const titles = [
      "Adding a photo",
      "Viewing your progress photos",
      "Choosing and framing a cover photo",
      "Notes on a tree",
      "The Care Journal",
      "The Care Calendar",
      "The Monthly Guide",
      "The Roadmap",
      "Deleting a tree",
      "Your stats",
      "Updates and closing the app",
    ];
    for (const title of titles) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }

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
});

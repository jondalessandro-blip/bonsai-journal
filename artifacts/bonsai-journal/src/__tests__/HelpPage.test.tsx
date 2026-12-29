import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import HelpPage from "@/pages/HelpPage";

describe("HelpPage", () => {
  it("shows the updated photo and care calendar help sections", () => {
    render(<HelpPage />);

    const titles = [
      "Adding a photo",
      "Viewing your progress photos",
      "Choosing and framing a cover photo",
      "The Care Calendar",
      "The Monthly Guide",
      "The Roadmap",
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
  });
});

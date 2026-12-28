import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import HelpPage from "@/pages/HelpPage";

describe("HelpPage", () => {
  it("explains automatic cover frames and reposition controls", () => {
    render(<HelpPage />);

    const photoHelp = screen.getByRole("heading", { name: "Adding a photo" }).closest("section");
    expect(photoHelp).toHaveTextContent(
      "The app picks a tall or wide frame to suit your cover photo. To change it, tap Reposition on the tree's page and choose Portrait, Landscape, or Fit whole photo to show the entire picture there and on the Collection page. With Portrait and Landscape, the Collection picture fills its frame, so the edges may be cropped.",
    );
  });
});

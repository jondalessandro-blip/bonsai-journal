import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { CoverImage } from "@/components/CoverImage";
import type { CoverPosition } from "@/lib/coverPosition";

function renderCover(position?: CoverPosition | null, fillParent = false) {
  return render(
    <div className="relative aspect-[4/3] overflow-hidden">
      <CoverImage
        src="/tree.jpg"
        alt="Japanese maple"
        position={position}
        fillParent={fillParent}
      />
    </div>,
  );
}

describe("CoverImage", () => {
  it("renders a landscape cover with fit off using the saved position and no blurred copy", () => {
    renderCover({ x: 30, y: 65, zoom: 1.6, frame: "landscape", fit: false });

    const cover = screen.getByTestId("cover-image");
    const image = screen.getByRole("img", { name: "Japanese maple" });
    expect(cover).toHaveAttribute("data-cover-mode", "landscape");
    expect(image).toHaveStyle({
      objectFit: "cover",
      objectPosition: "30% 65%",
      transform: "scale(1.6)",
      transformOrigin: "30% 65%",
    });
    expect(screen.queryByTestId("cover-image-frame")).toBeNull();
    expect(cover.querySelector('img[aria-hidden="true"]')).toBeNull();
  });

  it("defaults a legacy position without frame or fit to landscape cover", () => {
    renderCover({ x: 45, y: 55, zoom: 1.2 });

    expect(screen.getByTestId("cover-image")).toHaveAttribute("data-cover-mode", "landscape");
    expect(screen.getByRole("img", { name: "Japanese maple" })).toHaveStyle({
      objectFit: "cover",
      objectPosition: "45% 55%",
      transform: "scale(1.2)",
    });
    expect(screen.queryByTestId("cover-image-frame")).toBeNull();
  });

  it("centers a clipped 3-by-4 portrait frame over a blurred background", () => {
    renderCover({ x: 25, y: 70, zoom: 1.5, frame: "portrait", fit: false });

    const cover = screen.getByTestId("cover-image");
    const frame = screen.getByTestId("cover-image-frame");
    const image = screen.getByRole("img", { name: "Japanese maple" });
    const background = cover.querySelector('img[aria-hidden="true"]');

    expect(cover).toHaveAttribute("data-cover-mode", "portrait");
    expect(frame).toHaveClass("left-1/2", "h-full", "aspect-[3/4]", "overflow-hidden");
    expect(image).toHaveStyle({
      objectFit: "cover",
      objectPosition: "25% 70%",
      transform: "scale(1.5)",
    });
    expect(background).toHaveAttribute("src", "/tree.jpg");
    expect(background).toHaveAttribute("alt", "");
    expect(background).toHaveAttribute("aria-hidden", "true");
    expect(background).toHaveClass("blur-xl", "brightness-75", "scale-[1.08]");
    expect(image).toHaveClass("relative");
    expect(image).not.toHaveClass("blur-xl", "brightness-75");
  });

  it("fills the parent for a portrait cover without a blurred copy when fillParent is on", () => {
    renderCover(
      { x: 25, y: 70, zoom: 1.5, frame: "portrait", fit: false },
      true,
    );

    const cover = screen.getByTestId("cover-image");
    const image = screen.getByRole("img", { name: "Japanese maple" });

    expect(cover).toHaveAttribute("data-cover-mode", "landscape");
    expect(screen.queryByTestId("cover-image-frame")).toBeNull();
    expect(image).toHaveStyle({
      objectFit: "cover",
      objectPosition: "25% 70%",
      transform: "scale(1.5)",
      transformOrigin: "25% 70%",
    });
    expect(cover.querySelector('img[aria-hidden="true"]')).toBeNull();
  });

  it("shows the whole photo in fit mode even when fillParent is on", () => {
    renderCover({ x: 5, y: 90, zoom: 2.4, frame: "portrait", fit: true }, true);

    const cover = screen.getByTestId("cover-image");
    const image = screen.getByRole("img", { name: "Japanese maple" });
    expect(cover).toHaveAttribute("data-cover-mode", "fit");
    expect(screen.queryByTestId("cover-image-frame")).toBeNull();
    expect(image).toHaveStyle({
      objectFit: "contain",
      objectPosition: "center",
      transform: "none",
      transformOrigin: "center",
    });
    expect(image).toHaveClass("relative");
    expect(image).not.toHaveClass("blur-xl", "brightness-75");
    expect(cover.querySelector('img[aria-hidden="true"]')).toHaveAttribute("src", "/tree.jpg");
    expect(cover).not.toHaveClass("bg-black");
  });
});

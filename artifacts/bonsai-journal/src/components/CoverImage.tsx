import type { ImgHTMLAttributes } from "react";
import type { CoverPosition } from "@/lib/coverPosition";

interface CoverImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string;
  position?: CoverPosition | null;
  fillParent?: boolean;
}

export function CoverImage({
  src,
  position,
  fillParent = false,
  alt = "",
  className = "",
  ...imageProps
}: CoverImageProps) {
  const frame = position?.frame ?? "landscape";
  const fit = position?.fit ?? false;
  const mode = fit
    ? "fit"
    : frame === "portrait" && !fillParent
      ? "portrait"
      : "landscape";
  const imageStyle =
    mode === "fit"
      ? {
          objectFit: "contain" as const,
          objectPosition: "center",
          transform: "none",
          transformOrigin: "center",
        }
      : {
          objectFit: "cover" as const,
          objectPosition: `${position?.x ?? 50}% ${position?.y ?? 50}%`,
          transform: `scale(${Math.max(position?.zoom ?? 1, 1)})`,
          transformOrigin: `${position?.x ?? 50}% ${position?.y ?? 50}%`,
        };

  return (
    <div
      data-testid="cover-image"
      data-cover-mode={mode}
      className="absolute inset-0 overflow-hidden"
    >
      {mode !== "landscape" && (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          draggable={false}
          loading={imageProps.loading}
          decoding={imageProps.decoding}
          className="pointer-events-none absolute inset-0 h-full w-full scale-[1.08] object-cover blur-xl brightness-75"
        />
      )}
      {mode === "portrait" ? (
        <div
          data-cover-frame
          data-testid="cover-image-frame"
          className="absolute left-1/2 top-0 h-full aspect-[3/4] -translate-x-1/2 overflow-hidden"
        >
          <img
            {...imageProps}
            src={src}
            alt={alt}
            draggable={false}
            className={`relative h-full w-full ${className}`}
            style={{ ...imageStyle, ...imageProps.style }}
          />
        </div>
      ) : (
        <img
          {...imageProps}
          src={src}
          alt={alt}
          draggable={false}
          className={`relative h-full w-full ${className}`}
          style={{ ...imageStyle, ...imageProps.style }}
        />
      )}
    </div>
  );
}

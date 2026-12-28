export type CoverFrame = "portrait" | "landscape";

const IMAGE_SIZE_TIMEOUT_MS = 3000;

export function readCoverFrame(photoUrl: string): Promise<CoverFrame> {
  return new Promise((resolve) => {
    let image: HTMLImageElement;
    try {
      image = new Image();
    } catch {
      resolve("landscape");
      return;
    }

    let settled = false;
    const finish = (frame: CoverFrame) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(frame);
    };

    const timeout = setTimeout(() => finish("landscape"), IMAGE_SIZE_TIMEOUT_MS);
    image.onload = () => {
      const { naturalWidth, naturalHeight } = image;
      finish(
        naturalWidth > 0 && naturalHeight > naturalWidth
          ? "portrait"
          : "landscape",
      );
    };
    image.onerror = () => finish("landscape");

    try {
      image.src = photoUrl;
      if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
        finish(image.naturalHeight > image.naturalWidth ? "portrait" : "landscape");
      }
    } catch {
      finish("landscape");
    }
  });
}

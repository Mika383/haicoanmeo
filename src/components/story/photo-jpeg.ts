type PhotoArea = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const maxJpegBytes = 10_000_000;
const maxCanvasEdge = 4096;

async function encodeJpeg(
  file: File,
  image: HTMLImageElement,
  area: PhotoArea,
  maxEdge: number,
) {
  let scale = Math.min(1, maxEdge / Math.max(area.width, area.height));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas unavailable");

  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      canvas.width = Math.max(1, Math.round(area.width * scale));
      canvas.height = Math.max(1, Math.round(area.height * scale));
      context.imageSmoothingQuality = "high";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(
        image,
        area.x,
        area.y,
        area.width,
        area.height,
        0,
        0,
        canvas.width,
        canvas.height,
      );

      for (const quality of [0.92, 0.82]) {
        const jpeg = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality),
        );
        if (!jpeg || jpeg.type !== "image/jpeg") break;
        if (jpeg.size > 0 && jpeg.size < maxJpegBytes) {
          return new File(
            [jpeg],
            file.name.replace(/\.[^.]+$/, "") + ".jpg",
            { type: "image/jpeg" },
          );
        }
      }

      scale *= 0.75;
    }
    throw new Error("Could not encode a JPEG within the upload limit");
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function preparePhotoJpeg(
  file: File,
  crop?: { image: HTMLImageElement; area: PhotoArea; maxEdge: number },
) {
  if (crop) return encodeJpeg(file, crop.image, crop.area, crop.maxEdge);

  const url = URL.createObjectURL(file);
  const image = new window.Image();
  try {
    image.src = url;
    await image.decode();
    return await encodeJpeg(
      file,
      image,
      { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight },
      maxCanvasEdge,
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

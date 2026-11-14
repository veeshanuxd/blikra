import sharp from "sharp";
import { PREPARE_JPEG_QUALITY, PREPARE_MAX_EDGE } from "./prepare-spec";

/** Same resize and EXIF orientation correction the browser applies before a critique. */
export async function prepareImageBuffer(bytes: Uint8Array): Promise<{ base64: string; mimeType: "image/jpeg" }> {
  const jpeg = await sharp(bytes)
    .rotate()
    .resize({
      width: PREPARE_MAX_EDGE,
      height: PREPARE_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: Math.round(PREPARE_JPEG_QUALITY * 100) })
    .toBuffer();
  return { base64: jpeg.toString("base64"), mimeType: "image/jpeg" };
}

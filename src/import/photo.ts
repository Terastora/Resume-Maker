import { ImportError } from '../model/migrate';

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
/** Enough for a 70 mm photograph at 300 dpi with some room to crop. */
const MAX_EDGE = 1200;
const QUALITY = 0.86;

/** Decodes, scales and re-encodes a picture. Re-encoding also removes camera and location metadata. */
export async function readPhoto(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif|avif|bmp)$/.test(file.type)) {
    throw new ImportError('Choose a JPEG, PNG or WebP picture.');
  }
  if (file.size > MAX_SOURCE_BYTES) throw new ImportError('This picture is larger than 25 MB.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImportError('This picture could not be read. It may be damaged.');
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  // JPEG has no transparency; without this, clear areas turn black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', QUALITY);
}

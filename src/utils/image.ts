import { LIMITS } from '../types';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/**
 * Reads an uploaded image file (PNG, JPG, WebP, or SVG), rasterizes it onto a
 * compact 160x160 square canvas so SVGs are safe and file sizes stay tiny in
 * Firestore, and returns a PNG/WebP base64 data URL.
 */
export async function processLogoFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Please choose a PNG, JPG, WebP, or SVG image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick a file under 5 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file.'));
    el.src = rawDataUrl;
  });

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is not available in this browser.');
  }

  // Fit inside square preserving aspect ratio
  const scale = Math.min(size / Math.max(1, img.width), size / Math.max(1, img.height));
  const drawW = Math.max(1, img.width * scale);
  const drawH = Math.max(1, img.height * scale);
  const offsetX = (size - drawW) / 2;
  const offsetY = (size - drawH) / 2;

  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  let out = canvas.toDataURL('image/png');
  if (out.length > LIMITS.LOGO_DATA_URL_MAX) {
    out = canvas.toDataURL('image/webp', 0.85);
  }
  if (out.length > LIMITS.LOGO_DATA_URL_MAX) {
    out = canvas.toDataURL('image/jpeg', 0.8);
  }
  if (out.length > LIMITS.LOGO_DATA_URL_MAX) {
    throw new Error('Logo image is too detailed to save. Try a simpler image.');
  }

  return out;
}

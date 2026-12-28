/**
 * Compresses an uploaded image in the browser using HTML5 Canvas
 * so product and owner photos stay crisp while staying compact for
 * localStorage, Cloudflare D1 (450 KB snapshot limit) and R2 backups.
 */
export interface CompressedImageResult {
  dataUrl: string;
  originalKb: number;
  compressedKb: number;
  width: number;
  height: number;
}

export async function compressProductImage(
  file: File,
  maxDimension = 520,
  quality = 0.68,
  maxTargetKb = 55,
): Promise<CompressedImageResult> {
  const originalKb = Math.max(1, Math.round(file.size / 1024));

  const dataUrlInput = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture image impossible.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format image non reconnu.'));
    el.src = dataUrlInput;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte graphique indisponible.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let compressed = canvas.toDataURL('image/jpeg', quality);
  if (estimateDataUrlKb(compressed) > maxTargetKb) {
    compressed = canvas.toDataURL('image/jpeg', 0.5);
  }
  if (estimateDataUrlKb(compressed) > maxTargetKb) {
    compressed = canvas.toDataURL('image/jpeg', 0.36);
  }

  return {
    dataUrl: compressed,
    originalKb,
    compressedKb: estimateDataUrlKb(compressed),
    width,
    height,
  };
}

/**
 * Center-crops and compresses the shop owner portrait into a crisp square avatar (~8–20 KB).
 */
export async function compressAvatarImage(file: File, size = 256): Promise<CompressedImageResult> {
  const originalKb = Math.max(1, Math.round(file.size / 1024));

  const dataUrlInput = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture image impossible.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format image non reconnu.'));
    el.src = dataUrlInput;
  });

  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.round((img.width - side) / 2));
  const sy = Math.max(0, Math.round((img.height - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique indisponible.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  let compressed = canvas.toDataURL('image/jpeg', 0.72);
  if (estimateDataUrlKb(compressed) > 22) {
    compressed = canvas.toDataURL('image/jpeg', 0.54);
  }

  return {
    dataUrl: compressed,
    originalKb,
    compressedKb: estimateDataUrlKb(compressed),
    width: size,
    height: size,
  };
}

export function estimateDataUrlKb(dataUrl: string): number {
  const base64Part = dataUrl.split(',')[1] || '';
  const bytes = Math.round((base64Part.length * 3) / 4);
  return Math.max(1, Math.round(bytes / 1024));
}

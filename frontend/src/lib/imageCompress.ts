/**
 * Kompres & resize gambar di browser menjadi WebP (< 150 KB)
 * sebelum diunggah ke server.
 */
export async function compressImageToWebP(
  file: File,
  maxBytes = 150 * 1024,
  maxDimension = 600
): Promise<File> {
  const bitmap = await createImageBitmap(file);
  let width = bitmap.width;
  let height = bitmap.height;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas 2D tidak didukung browser.');
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const qualities = [0.85, 0.72, 0.58, 0.45, 0.32];
  let resultBlob: Blob | null = null;

  for (const q of qualities) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', q)
    );
    if (blob) {
      resultBlob = blob;
      if (blob.size <= maxBytes) {
        break;
      }
    }
  }

  if (!resultBlob) {
    throw new Error('Gagal mengompres gambar ke WebP.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'pasfoto';
  return new File([resultBlob], `${baseName}.webp`, { type: 'image/webp' });
}

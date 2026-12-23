/**
 * Préparation d'un fichier avant envoi au serveur (navigateur uniquement) : une photo trop lourde
 * est réduite (2 000 px de côté au plus, JPEG) pour passer sur une connexion mobile lente et rester
 * sous la limite de 4 Mo. Les autres fichiers sont envoyés tels quels.
 */

export const UPLOAD_LIMIT_BYTES = 4 * 1024 * 1024;
const RESIZE_ABOVE_BYTES = 1.5 * 1024 * 1024;
const MAX_SIDE = 2000;

export const IMPORT_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.ods,.csv,application/pdf,image/png,image/jpeg,image/webp";

export async function prepareUpload(file: File): Promise<File> {
  const isImage = /^image\/(jpeg|png|webp)$/.test(file.type);
  if (!isImage || file.size <= RESIZE_ABOVE_BYTES) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function uploadTooLarge(file: File) {
  return file.size > UPLOAD_LIMIT_BYTES;
}

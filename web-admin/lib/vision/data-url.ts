import { compressImage } from './compress';

/** A picture from the phone as a small JPEG in text form, which the API takes inside JSON. */
export async function smallDataUrl(file: Blob, maxSide: number, quality: number): Promise<string> {
  const small = await compressImage(file, maxSide, quality);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(small);
  });
}

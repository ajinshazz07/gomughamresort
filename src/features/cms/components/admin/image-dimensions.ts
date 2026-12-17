/** Reads an image's pixel size in the browser; null when the browser can't decode it. */
export async function imageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

export async function imageFormData(file: File, extra: Record<string, string> = {}): Promise<FormData> {
  const form = new FormData();
  form.set("file", file);
  const size = await imageDimensions(file);
  if (size) {
    form.set("width", String(size.width));
    form.set("height", String(size.height));
  }
  for (const [k, v] of Object.entries(extra)) form.set(k, v);
  return form;
}

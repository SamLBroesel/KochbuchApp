/**
 * One picture per recipe, found by name: "Kochbuch/bilder/Rindergulasch.jpg" belongs to
 * "Kochbuch/rezepte/Rindergulasch.cook". The recipe file stays untouched; renaming or deleting a recipe in the
 * app takes its picture along. The app always saves JPEG; pictures put there on the PC may also be PNG or WebP.
 */

export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
/** Longer side of saved pictures: sharp on the tablet, small in Drive and in the local cache. */
export const MAX_IMAGE_SIDE = 1200;
export const IMAGE_QUALITY = 0.85;

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot).toLowerCase();
}

export function isImageFileName(fileName: string): boolean {
  return IMAGE_EXTENSIONS.includes(extensionOf(fileName));
}

/** The name without extension, compared case-insensitively: "Rindergulasch.cook" and "rindergulasch.JPG" match. */
export function matchKey(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return (dot < 0 ? fileName : fileName.slice(0, dot)).normalize('NFC').toLowerCase();
}

/** Name of the picture the app saves for a recipe file. */
export function imageFileNameFor(recipeFileName: string): string {
  const dot = recipeFileName.lastIndexOf('.');
  return `${dot < 0 ? recipeFileName : recipeFileName.slice(0, dot)}.jpg`;
}

/** New name of a picture when its recipe is renamed; the picture keeps its own extension. */
export function renamedImageName(imageFileName: string, newRecipeFileName: string): string {
  const dot = imageFileName.lastIndexOf('.');
  const extension = dot < 0 ? '.jpg' : imageFileName.slice(dot);
  const recipeDot = newRecipeFileName.lastIndexOf('.');
  return (recipeDot < 0 ? newRecipeFileName : newRecipeFileName.slice(0, recipeDot)) + extension;
}

export interface NamedFile {
  name: string;
  modifiedTime: string;
}

/**
 * Picks the picture for each recipe key. If there are several (e.g. a .png from the PC and a .jpg from the
 * app), the most recently changed one wins.
 */
export function pickImages<T extends NamedFile>(files: T[]): Map<string, T> {
  const byKey = new Map<string, T>();
  for (const file of files) {
    if (!isImageFileName(file.name)) continue;
    const key = matchKey(file.name);
    const known = byKey.get(key);
    if (!known || file.modifiedTime > known.modifiedTime) byKey.set(key, file);
  }
  return byKey;
}

/** All pictures that belong to a recipe file, whatever their extension. */
export function imagesOfRecipe<T extends NamedFile>(files: T[], recipeFileName: string): T[] {
  const key = matchKey(recipeFileName);
  return files.filter((file) => isImageFileName(file.name) && matchKey(file.name) === key);
}

/** Size after scaling down so the longer side is at most `max`; never scales up. */
export function scaledSize(
  width: number,
  height: number,
  max = MAX_IMAGE_SIDE,
): { width: number; height: number } {
  const factor = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) };
}

/**
 * Text from the clipboard or a link field that points to a picture: an http(s) address or a data: URL.
 * Google's "Bildadresse kopieren" gives either. Returns null for anything else.
 */
export function imageAddressFrom(text: string): string | null {
  const value = text.trim();
  if (/^data:image\/[a-z+.-]+;base64,/i.test(value)) return value;
  if (!/^https?:\/\/\S+$/i.test(value)) return null;
  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

/** Google image search for the recipe title, opened in a new tab. */
export function googleImageSearchUrl(title: string): string {
  return `https://www.google.com/search?${new URLSearchParams({ tbm: 'isch', q: title }).toString()}`;
}

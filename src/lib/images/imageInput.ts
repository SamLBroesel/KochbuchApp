import { IMAGE_QUALITY, imageAddressFrom, scaledSize } from './recipeImage';

/**
 * Getting a picture into the app: from a file, the clipboard or a web address. Every picture is scaled down
 * and saved as JPEG, whatever came in. Browser only (canvas, clipboard); the decisions behind it are in
 * recipeImage.ts and tested there.
 */

const NOT_AN_IMAGE = 'Das ist kein Bild, das die App lesen kann.';

/** Scales down to the size limit and encodes as JPEG on a white background (for transparent PNGs). */
export async function toRecipeJpeg(source: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch (error) {
    throw new Error(NOT_AN_IMAGE, { cause: error });
  }
  const { width, height } = scaledSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Das Bild konnte nicht verkleinert werden.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', IMAGE_QUALITY),
  );
  if (!jpeg) throw new Error('Das Bild konnte nicht verkleinert werden.');
  return jpeg;
}

/**
 * Downloads a picture from the web. Works when the image server allows it (many do, e.g. Wikimedia or the
 * Chefkoch image server); otherwise the browser refuses and the user can copy the picture itself instead.
 */
export async function downloadImage(address: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(address, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (error) {
    throw new Error(
      'Diese Seite erlaubt das Herunterladen nicht. Bitte lange auf das Bild drücken, „Bild kopieren“ wählen und hier einfügen.',
      { cause: error },
    );
  }
  if (!response.ok) throw new Error(`Das Bild ist nicht abrufbar (Fehler ${response.status}).`);
  const blob = await response.blob();
  if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') {
    throw new Error(
      'Unter dieser Adresse liegt eine Webseite, kein Bild. Bitte „Bildadresse kopieren“ statt „Link kopieren“ wählen.',
    );
  }
  return blob;
}

/** Reads a picture, or a picture address, from the clipboard (asks for permission the first time). */
export async function imageFromClipboard(): Promise<Blob> {
  if (!navigator.clipboard?.read) {
    throw new Error('Dieser Browser erlaubt kein Einfügen per Knopf. Bitte Strg+V drücken.');
  }
  let items: ClipboardItems;
  try {
    items = await navigator.clipboard.read();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      throw new Error('Kein Zugriff auf die Zwischenablage. Bitte das Einfügen erlauben.', { cause: error });
    }
    throw new Error('Die Zwischenablage ist leer oder nicht lesbar.', { cause: error });
  }
  for (const item of items) {
    const imageType = item.types.find((type) => type.startsWith('image/'));
    if (imageType) return item.getType(imageType);
  }
  for (const item of items) {
    if (!item.types.includes('text/plain')) continue;
    const address = imageAddressFrom(await (await item.getType('text/plain')).text());
    if (address) return downloadImage(address);
  }
  throw new Error('In der Zwischenablage ist kein Bild und keine Bildadresse.');
}

/** What a paste event carries that the picture section can use, or null to leave the event alone. */
export function pastedImage(event: ClipboardEvent): { file: Blob } | { address: string } | null {
  const data = event.clipboardData;
  if (!data) return null;
  const file = [...data.files].find((candidate) => candidate.type.startsWith('image/'));
  if (file) return { file };
  const address = imageAddressFrom(data.getData('text/plain'));
  return address ? { address } : null;
}

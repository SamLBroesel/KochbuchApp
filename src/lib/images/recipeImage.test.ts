import { describe, expect, it } from 'vitest';
import {
  googleImageSearchUrl,
  imageAddressFrom,
  imageFileNameFor,
  imagesOfRecipe,
  isImageFileName,
  matchKey,
  pickImages,
  renamedImageName,
  scaledSize,
} from './recipeImage';

describe('recipe image names', () => {
  it('recognizes picture files', () => {
    expect(isImageFileName('Gulasch.jpg')).toBe(true);
    expect(isImageFileName('Gulasch.JPEG')).toBe(true);
    expect(isImageFileName('Gulasch.webp')).toBe(true);
    expect(isImageFileName('Gulasch.cook')).toBe(false);
    expect(isImageFileName('jpg')).toBe(false);
  });

  it('matches picture and recipe by name, ignoring case and extension', () => {
    expect(matchKey('Rindergulasch.cook')).toBe(matchKey('rindergulasch.JPG'));
    expect(matchKey('Omas Gulasch.v2.cook')).toBe('omas gulasch.v2');
    // Umlauts composed differently (macOS vs. Windows) still match.
    expect(matchKey('Kartoffelsuppe mit Wu\u0308rstchen.jpg')).toBe(
      matchKey('Kartoffelsuppe mit W\u00fcrstchen.cook'),
    );
  });

  it('names the saved picture after the recipe file', () => {
    expect(imageFileNameFor('Rindergulasch.cook')).toBe('Rindergulasch.jpg');
    expect(imageFileNameFor('Omas Gulasch, scharf.cook')).toBe('Omas Gulasch, scharf.jpg');
  });

  it('renames a picture along with its recipe, keeping the extension', () => {
    expect(renamedImageName('Gulasch.png', 'Omas Gulasch.cook')).toBe('Omas Gulasch.png');
    expect(renamedImageName('Gulasch.jpg', 'Gulasch v2.cook')).toBe('Gulasch v2.jpg');
  });

  it('picks the newest picture per recipe and ignores other files', () => {
    const files = [
      { id: '1', name: 'Gulasch.png', modifiedTime: '2026-01-01T00:00:00Z' },
      { id: '2', name: 'Gulasch.jpg', modifiedTime: '2026-03-01T00:00:00Z' },
      { id: '3', name: 'Suppe.jpg', modifiedTime: '2026-02-01T00:00:00Z' },
      { id: '4', name: 'Liesmich.txt', modifiedTime: '2026-02-01T00:00:00Z' },
    ];
    const picked = pickImages(files);
    expect([...picked.keys()]).toEqual(['gulasch', 'suppe']);
    expect(picked.get('gulasch')?.id).toBe('2');
    expect(imagesOfRecipe(files, 'Gulasch.cook').map((file) => file.id)).toEqual(['1', '2']);
  });
});

describe('scaledSize', () => {
  it('scales the longer side down to the limit', () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 1200, height: 900 });
    expect(scaledSize(1080, 1920)).toEqual({ width: 675, height: 1200 });
  });

  it('never scales up', () => {
    expect(scaledSize(640, 480)).toEqual({ width: 640, height: 480 });
  });
});

describe('imageAddressFrom', () => {
  it('accepts web addresses and data URLs', () => {
    expect(
      imageAddressFrom(' https://img.chefkoch-cdn.de/rezepte/1/bilder/2/crop-960x640/gulasch.jpg '),
    ).toBe('https://img.chefkoch-cdn.de/rezepte/1/bilder/2/crop-960x640/gulasch.jpg');
    expect(imageAddressFrom('data:image/jpeg;base64,/9j/4AAQ')).toBe('data:image/jpeg;base64,/9j/4AAQ');
  });

  it('rejects other text', () => {
    expect(imageAddressFrom('Gulasch mit Nudeln')).toBeNull();
    expect(imageAddressFrom('ftp://example.com/a.jpg')).toBeNull();
    expect(imageAddressFrom('https://example.com/a b.jpg')).toBeNull();
    expect(imageAddressFrom('data:text/html;base64,AAAA')).toBeNull();
  });
});

describe('googleImageSearchUrl', () => {
  it('searches images for the title', () => {
    const url = new URL(googleImageSearchUrl('Omas Rindergulasch'));
    expect(url.searchParams.get('tbm')).toBe('isch');
    expect(url.searchParams.get('q')).toBe('Omas Rindergulasch');
  });
});

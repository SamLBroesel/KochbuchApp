import { describe, expect, it } from 'vitest';
import {
  fileByNameQuery,
  filesInFolderQuery,
  folderQuery,
  multipartUploadBlob,
  multipartUploadBody,
} from './driveQuery';

describe('folderQuery', () => {
  it('finds a top-level folder by name', () => {
    expect(folderQuery('Stirwise')).toBe(
      "name = 'Stirwise' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
    );
  });

  it('restricts to a parent folder', () => {
    expect(folderQuery('rezepte', 'abc')).toBe(
      "name = 'rezepte' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and 'abc' in parents",
    );
  });

  it('escapes quotes and backslashes in names', () => {
    expect(folderQuery("Oma's \\ Rezepte")).toContain("name = 'Oma\\'s \\\\ Rezepte'");
  });
});

describe('filesInFolderQuery', () => {
  it('lists non-folder files in a folder', () => {
    expect(filesInFolderQuery('xyz')).toBe(
      "'xyz' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false",
    );
  });
});

describe('fileByNameQuery', () => {
  it('finds a file by name within a folder', () => {
    expect(fileByNameQuery("Oma's Kuchen.cook", 'f1')).toBe(
      "name = 'Oma\\'s Kuchen.cook' and 'f1' in parents and trashed = false",
    );
  });
});

describe('multipartUploadBody', () => {
  it('puts metadata and content into two parts', () => {
    const body = multipartUploadBody({ name: 'A.cook', parents: ['f1'] }, 'Text', 'text/plain', 'XYZ');
    expect(body.split('\r\n')).toEqual([
      '--XYZ',
      'Content-Type: application/json; charset=UTF-8',
      '',
      '{"name":"A.cook","parents":["f1"]}',
      '--XYZ',
      'Content-Type: text/plain',
      '',
      'Text',
      '--XYZ--',
      '',
    ]);
  });
});

describe('multipartUploadBlob', () => {
  it('wraps binary content between metadata and closing boundary', async () => {
    const content = new Blob([new Uint8Array([0xff, 0xd8, 0x00, 0xd9])], { type: 'image/jpeg' });
    const body = multipartUploadBlob({ name: 'A.jpg' }, content, 'XYZ');
    const bytes = new Uint8Array(await body.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    expect(
      text.startsWith('--XYZ\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"A.jpg"}\r\n'),
    ).toBe(true);
    expect(text).toContain('--XYZ\r\nContent-Type: image/jpeg\r\n\r\n');
    expect(text.endsWith('\r\n--XYZ--\r\n')).toBe(true);
    // The picture bytes arrive unchanged.
    const start = bytes.length - '\r\n--XYZ--\r\n'.length - 4;
    expect([...bytes.slice(start, start + 4)]).toEqual([0xff, 0xd8, 0x00, 0xd9]);
  });
});

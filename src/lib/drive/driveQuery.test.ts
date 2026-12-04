import { describe, expect, it } from 'vitest';
import { fileByNameQuery, filesInFolderQuery, folderQuery, multipartUploadBody } from './driveQuery';

describe('folderQuery', () => {
  it('finds a top-level folder by name', () => {
    expect(folderQuery('Kochbuch')).toBe(
      "name = 'Kochbuch' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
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

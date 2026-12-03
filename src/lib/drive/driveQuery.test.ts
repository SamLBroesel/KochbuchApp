import { describe, expect, it } from 'vitest';
import { filesInFolderQuery, folderQuery } from './driveQuery';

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

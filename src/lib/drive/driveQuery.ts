/** Builds Drive API search queries (https://developers.google.com/drive/api/guides/search-files). */

export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

function quote(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function folderQuery(name: string, parentId?: string): string {
  const parts = [`name = ${quote(name)}`, `mimeType = ${quote(FOLDER_MIME_TYPE)}`, 'trashed = false'];
  if (parentId) parts.push(`${quote(parentId)} in parents`);
  return parts.join(' and ');
}

export function filesInFolderQuery(folderId: string): string {
  return `${quote(folderId)} in parents and mimeType != ${quote(FOLDER_MIME_TYPE)} and trashed = false`;
}

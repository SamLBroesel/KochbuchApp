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

export function fileByNameQuery(name: string, folderId: string): string {
  return `name = ${quote(name)} and ${quote(folderId)} in parents and trashed = false`;
}

/**
 * Body of a multipart upload (metadata + content in one request), see
 * https://developers.google.com/drive/api/guides/manage-uploads#multipart
 */
export function multipartUploadBody(
  metadata: Record<string, unknown>,
  content: string,
  contentType: string,
  boundary: string,
): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${contentType}`,
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

/** Multipart upload body for binary content such as pictures; the browser sends the Blob as is. */
export function multipartUploadBlob(
  metadata: Record<string, unknown>,
  content: Blob,
  boundary: string,
): Blob {
  const head = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${content.type || 'application/octet-stream'}`,
    '',
    '',
  ].join('\r\n');
  return new Blob([head, content, `\r\n--${boundary}--\r\n`]);
}

export function filesInFolderQuery(folderId: string): string {
  return `${quote(folderId)} in parents and mimeType != ${quote(FOLDER_MIME_TYPE)} and trashed = false`;
}

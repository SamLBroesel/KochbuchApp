import type { RecipeSource, RemoteRecipeFile } from '../recipes/sync';
import { DriveClient, SCOPE_READ_ALL } from './driveClient';

/**
 * One Drive client for the whole app. Read-all scope, because the narrower drive.file scope cannot see
 * recipes created on the PC (prototype result, see docs/konzept.md).
 */

const ROOT_FOLDER = 'Kochbuch';
const RECIPE_FOLDER = 'rezepte';

let client: DriveClient | null = null;

export function isDriveConfigured(): boolean {
  return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

export function driveClient(): DriveClient {
  client ??= new DriveClient(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '');
  return client;
}

/** Signs in if the token is missing or expired. Must run inside a user gesture (opens a popup). */
export async function ensureSignedIn(): Promise<DriveClient> {
  const drive = driveClient();
  if (!drive.isSignedIn) await drive.signIn(SCOPE_READ_ALL);
  return drive;
}

export class DriveRecipeSource implements RecipeSource {
  constructor(private readonly drive: DriveClient) {}

  async listRecipeFiles(): Promise<RemoteRecipeFile[]> {
    const root = await this.drive.findFolder(ROOT_FOLDER);
    const recipes = root ? await this.drive.findFolder(RECIPE_FOLDER, root.id) : null;
    if (!recipes) {
      throw new Error(`Ordner „${ROOT_FOLDER}/${RECIPE_FOLDER}“ in Google Drive nicht gefunden.`);
    }
    return this.drive.listFiles(recipes.id);
  }

  readText(id: string): Promise<string> {
    return this.drive.readText(id);
  }
}

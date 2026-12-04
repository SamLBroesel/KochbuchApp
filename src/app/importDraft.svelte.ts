import { saveNewRecipeFile } from '../lib/drive/driveSession';
import { importNotes, recipeFileName } from '../lib/import/cookPrompt';
import { parseRecipe } from '../lib/recipe/parser';
import { RECIPE_FILE_EXTENSION } from '../lib/recipes/sync';
import { library } from './library.svelte';
import { routeHref } from './routes';
import { settings } from './settings.svelte';

/**
 * The recipe being imported: source text, the .cook text from Claude (editable) and the save to Drive.
 * Kept outside the view, so leaving the page (e.g. to enter the API key) does not lose the work.
 */
class ImportDraft {
  source = $state('');
  cookText = $state('');
  /** File name typed by the user; empty means "derive from the title". */
  fileNameInput = $state('');
  converting = $state(false);
  saving = $state(false);
  status = $state('');
  error = $state('');
  /** 2 when Claude needed a correction round. */
  rounds = $state(0);

  readonly parsed = $derived(parseRecipe(this.cookText));
  readonly notes = $derived(importNotes(this.cookText));
  readonly fileName = $derived(
    withExtension(this.fileNameInput.trim() || recipeFileName(this.parsed.recipe.metadata.title)),
  );

  async convert(): Promise<void> {
    if (this.converting || !this.source.trim()) return;
    this.converting = true;
    this.error = '';
    try {
      // Loaded on demand: the Anthropic SDK is only needed here.
      const { convertRecipe } = await import('../lib/import/claudeImport');
      const result = await convertRecipe({
        apiKey: settings.apiKey,
        model: settings.model,
        sourceText: this.source,
        onProgress: (status) => (this.status = status),
      });
      this.cookText = result.cookText;
      this.rounds = result.rounds;
      this.fileNameInput = '';
    } catch (error) {
      this.error = message(error);
    } finally {
      this.converting = false;
      this.status = '';
    }
  }

  /** Must be started from a tap: it may open the Google sign-in to grant write access. */
  async save(): Promise<void> {
    if (this.saving || !this.cookText.trim()) return;
    this.saving = true;
    this.error = '';
    try {
      const file = await saveNewRecipeFile(this.fileName, this.cookText);
      await library.addSaved({
        id: file.id,
        fileName: file.name,
        modifiedTime: file.modifiedTime,
        text: this.cookText,
      });
      this.reset();
      location.hash = routeHref({ name: 'recipe', id: file.id });
    } catch (error) {
      this.error = message(error);
    } finally {
      this.saving = false;
    }
  }

  reset(): void {
    this.source = '';
    this.cookText = '';
    this.fileNameInput = '';
    this.error = '';
    this.rounds = 0;
  }
}

function withExtension(name: string): string {
  return name.toLowerCase().endsWith(RECIPE_FILE_EXTENSION) ? name : `${name}${RECIPE_FILE_EXTENSION}`;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const importDraft = new ImportDraft();

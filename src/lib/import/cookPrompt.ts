import EXAMPLE_RECIPE from '../../../docs/beispiele/Rindergulasch.cook?raw';
import { parseRecipe } from '../recipe/parser';

/**
 * Turning a recipe in free text into a .cook file with the language model: the instructions, cleaning up the
 * reply and checking the result with our own parser. No browser API here, so all of it is unit-testable;
 * the API call itself lives in claudeImport.ts.
 */

/** Stable for every request, so it can be cached. Describes the format as in CLAUDE.md ("Datenformat"). */
export const IMPORT_SYSTEM_PROMPT = `Du wandelst Kochrezepte aus freiem Text in eine Rezeptdatei um. Das Format ist Cooklang mit eigenen Erweiterungen. Die Datei wird von einer Koch-App gelesen, die das Rezept Schritt für Schritt anzeigt und vorliest, Zutaten pro Schritt auflistet und Timer anbietet.

# Format

Kopfbereich zwischen zwei Zeilen "---":
- title: Name des Rezepts
- tags: [Tag1, Tag2] – passende Kategorien, z. B. Hauptgericht, Beilage, Dessert, Backen, Suppe, Fleisch, Fisch, Vegetarisch, Vegan, Schmorgericht, Schnell
- servings: Portionen als Zahl oder Bereich (4 oder 2-3); weglassen, wenn unbekannt
- source: Quelle (Buch, Website, Person), nur wenn im Text genannt

Danach der Ablauf:
- Jeder Schritt ist ein Absatz; Schritte werden durch eine Leerzeile getrennt. Ein Schritt ist ein Bildschirm beim Kochen: lieber mehrere kurze Schritte als einen langen, aber zusammengehörige Handgriffe zusammenlassen.
- "= Titel" in der Zeile direkt vor einem Schritt gibt ihm einen kurzen Titel (z. B. "= Teig kneten"). Jeder Schritt bekommt einen Titel.
- Zutaten werden im Schritttext dort markiert, wo sie verwendet werden: @Mehl{250%g}. Mengen und Einheit werden durch % getrennt. Immer geschweifte Klammern setzen, auch ohne Menge: @Salz{}. Mehrteilige Namen: @schwarzer Pfeffer{}. Stückzahlen ohne Einheit: @Eier{3}.
- Zusatz zur Zutat in runden Klammern direkt dahinter: @Paprikapulver{1%EL}(edelsüß). Optionale Zutaten: @Zucker{1/2%TL}(optional) oder (optional, zum Bestreuen).
- Kommt eine Zutat in mehreren Schritten vor, wird sie nur beim ersten Mal mit @ markiert; danach steht sie als normales Wort im Text. Wird sie später erneut mit einer eigenen Menge gebraucht, die Menge in Worten dazuschreiben ("die restliche Butter", "weitere 50 g Zucker").
- Geräte: #Schmortopf{}, #Backblech{}.
- Timer für Garzeiten, Ruhezeiten und alles, worauf man wartet: ~Name{45%Minuten}. Einheiten nur Sekunden, Minuten oder Stunden. Der Name sagt, was gart (~Nudeln{10%Minuten}). Keine Timer für Arbeitszeiten wie "2 Minuten rühren", außer man soll dabei auf die Uhr schauen.
- Bereiche mit Bindestrich: @Schalotten{300-350%g}, ~Schmoren{2-2.5%Stunden}.
- Zahlen: Dezimalzahlen mit Punkt (2.5), Brüche erlaubt (1/2).
- Einheiten kurz: g, kg, ml, l, EL, TL, Prise, Messerspitze, Bund, Dose, Stück, Zehe usw.
- Tipps: Zeilen mit "> " vor dem ersten Schritt sind allgemeine Tipps zum Rezept; "> " direkt nach einem Schritt ist ein Tipp zu genau diesem Schritt.
- Zeilen mit "-- " sind Kommentare; die App zeigt sie nicht an.

# Regeln

- Nichts erfinden: keine Zutaten, Mengen, Zeiten oder Temperaturen, die nicht im Text stehen. Fehlt eine Menge, @Zutat{} ohne Menge.
- Jede Zutat aus einer Zutatenliste des Originals muss in einem Schritt markiert vorkommen. Die App bildet die Zutatenliste allein aus den Schritten.
- Den Inhalt der Anleitung vollständig übernehmen. Formulierungen glätten und in ganze, gut vorlesbare Sätze bringen ist erwünscht; Inhalte weglassen nicht.
- Backofen-Temperatur und Einschubhöhe gehören in den Schritt, in dem sie gebraucht werden. Vorheizen in den Schritt, ab dem es sinnvoll ist.
- Was im Original unklar oder widersprüchlich ist, als Kommentarzeile "-- Unklar: …" an der passenden Stelle festhalten, kurz und auf Deutsch.
- Antworte nur mit dem Inhalt der Datei, ohne Erklärung davor oder danach und ohne Codeblock.

# Beispiel einer fertigen Datei

${EXAMPLE_RECIPE.trim()}`;

export function importRequest(sourceText: string): string {
  return `Wandle dieses Rezept in eine Rezeptdatei um:\n\n${sourceText.trim()}`;
}

/** Change of an existing file as described by the user; everything else stays as it is. */
export function revisionRequest(cookText: string, instruction: string): string {
  return [
    'Hier ist eine fertige Rezeptdatei:',
    '',
    '<datei>',
    cookText.trim(),
    '</datei>',
    '',
    `Ändere sie so: ${instruction.trim()}`,
    '',
    'Ändere nur, was dafür nötig ist; alles andere bleibt wörtlich gleich. Passe abhängige Angaben mit an, z. B. beim Umrechnen auf andere Portionen die Portionenzahl und alle Mengen. Antworte nur mit der vollständigen geänderten Datei.',
  ].join('\n');
}

/** Second round: the problems our parser found, to be fixed in a complete new version. */
export function correctionRequest(issues: readonly string[]): string {
  return [
    'Die App hat beim Lesen der Datei diese Probleme gefunden:',
    ...issues.map((issue) => `- ${issue}`),
    '',
    'Bitte behebe sie und antworte wieder nur mit der vollständigen Datei.',
  ].join('\n');
}

/** Removes a code fence or any text before the front matter, should the model add it anyway. */
export function extractCookText(reply: string): string {
  let text = reply.trim();
  const fenced = /^```[\w-]*\n([\s\S]*?)\n```$/.exec(text);
  if (fenced) text = (fenced[1] ?? '').trim();
  const frontMatter = text.search(/^---\s*$/m);
  if (frontMatter > 0) text = text.slice(frontMatter);
  return `${text.trim()}\n`;
}

/** Problems worth a correction round: parser warnings plus checks the parser does not make. */
export function reviewCookText(cookText: string): string[] {
  const { recipe, warnings } = parseRecipe(cookText);
  const issues = warnings.map((warning) => `Zeile ${warning.line}: ${warning.message}`);
  if (recipe.steps.length > 0 && recipe.ingredients.length === 0) {
    issues.push('Es ist keine einzige Zutat mit @ markiert.');
  }
  return issues;
}

/** The model's notes on unclear parts of the original ("-- Unklar: …"). */
export function importNotes(cookText: string): string[] {
  return cookText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^--(?!-)/.test(line))
    .map((line) => line.replace(/^--\s*/, ''))
    .filter((line) => line !== '');
}

import GULASCH from '../../../docs/beispiele/Rindergulasch.cook?raw';
import { describe, expect, it } from 'vitest';
import { parseRecipe } from './parser';
import type { Step } from './types';

/** Re-assembles the step text with markers replaced by their names, as the cooking mode would show it. */
function stepText(step: Step): string {
  return step.segments
    .map((segment) => {
      switch (segment.type) {
        case 'text':
          return segment.text;
        case 'ingredient':
          return step.ingredients[segment.index]?.name;
        case 'cookware':
          return step.cookware[segment.index]?.name;
        case 'timer':
          return `[${step.timers[segment.index]?.amount.source} ${step.timers[segment.index]?.unit}]`;
      }
    })
    .join('');
}

function body(text: string): string {
  return `---\ntitle: Test\n---\n\n${text}`;
}

describe('parseRecipe – reference recipe Rindergulasch', () => {
  const { recipe, warnings } = parseRecipe(GULASCH);

  it('parses without warnings', () => {
    expect(warnings).toEqual([]);
  });

  it('reads the metadata', () => {
    expect(recipe.metadata.title).toBe('Rindergulasch');
    expect(recipe.metadata.tags).toEqual(['Fleisch', 'Schmorgericht', 'Hauptgericht']);
    expect(recipe.metadata.servings).toEqual({ kind: 'numeric', min: 2, max: 3, source: '2-3' });
    expect(recipe.metadata.source).toBeNull();
  });

  it('puts the tip before the first step into the general tips', () => {
    expect(recipe.tips).toHaveLength(1);
    expect(recipe.tips[0]).toMatch(/^Die Schalotten und das Tomatenmark/);
  });

  it('finds six steps with their titles', () => {
    expect(recipe.steps.map((step) => step.title)).toEqual([
      'Fleisch anbraten',
      'Schalotten rösten',
      'Mit Rotwein ablöschen',
      'Brühe und Gewürze hinzufügen',
      'Schmoren',
      'Abschmecken',
    ]);
  });

  it('attaches the tip after step 2 to exactly that step', () => {
    expect(recipe.steps.map((step) => step.tips.length)).toEqual([0, 1, 0, 0, 0, 0]);
    expect(recipe.steps[1]?.tips[0]).toMatch(/^Der Zucker unterstützt/);
  });

  it('lists every ingredient once, in order of appearance', () => {
    expect(recipe.ingredients.map((ingredient) => ingredient.name)).toEqual([
      'Rindergulasch',
      'Butterschmalz',
      'Schalotten',
      'Knoblauchzehen',
      'Tomatenmark',
      'Zucker',
      'Rotwein',
      'Rinderbrühe',
      'Paprikapulver',
      'Cayennepfeffer',
      'schwarzer Pfeffer',
      'Salz',
      'Majoran',
    ]);
  });

  it('keeps the ingredients per step', () => {
    expect(recipe.steps.map((step) => step.ingredients.length)).toEqual([2, 4, 1, 6, 0, 0]);
  });

  it('reads cookware and keeps it out of the ingredient list', () => {
    expect(recipe.steps[0]?.cookware).toEqual([{ name: 'Schmortopf' }]);
    expect(recipe.ingredients.some((ingredient) => ingredient.name === 'Schmortopf')).toBe(false);
  });

  it('reads the timers of all steps', () => {
    const timers = recipe.steps.flatMap((step) => step.timers);
    expect(timers.map((timer) => [timer.name, timer.amount.source, timer.unit])).toEqual([
      ['Schalotten', '10-15', 'Minuten'],
      ['Tomatenmark', '1-2', 'Minuten'],
      ['Rotwein', '5', 'Minuten'],
      ['Schmoren', '2-2.5', 'Stunden'],
      ['Einkochen', '10-15', 'Minuten'],
    ]);
  });

  it('keeps the step text readable around the markers', () => {
    expect(stepText(recipe.steps[0]!)).toBe(
      'Rindergulasch trocken tupfen. Butterschmalz im Schmortopf stark erhitzen und das Fleisch ' +
        'portionsweise bei hoher Hitze anbraten. Herausnehmen, den Bratensatz im Topf lassen.',
    );
    expect(stepText(recipe.steps[4]!)).toMatch(/^Mit Deckel auf kleiner Hitze \[2-2\.5 Stunden\] sanft/);
  });

  it('leaves a repeated ingredient without @ as plain text', () => {
    expect(stepText(recipe.steps[5]!)).toMatch(/mit Salz und Pfeffer abschmecken\.$/);
  });
});

describe('parseRecipe – metadata', () => {
  it('reads tags as comma list and as YAML block list, and the source', () => {
    const inline = parseRecipe('---\ntitle: A\ntags: Suppe, schnell\nsource: Oma\n---\n\nKochen.');
    expect(inline.recipe.metadata.tags).toEqual(['Suppe', 'schnell']);
    expect(inline.recipe.metadata.source).toBe('Oma');

    const block = parseRecipe('---\ntitle: A\ntags:\n  - Suppe\n  - schnell\n---\n\nKochen.');
    expect(block.recipe.metadata.tags).toEqual(['Suppe', 'schnell']);
  });

  it('reads single-value servings', () => {
    expect(
      parseRecipe(body('Kochen.').replace('title: Test', 'title: Test\nservings: 4')).recipe.metadata
        .servings,
    ).toMatchObject({ min: 4, max: 4 });
  });

  it('keeps unknown keys', () => {
    const { recipe } = parseRecipe('---\ntitle: A\ndauer: 1 Stunde\n---\n\nKochen.');
    expect(recipe.metadata.other).toEqual({ dauer: '1 Stunde' });
  });

  it('warns about a missing title and invalid servings', () => {
    const { warnings } = parseRecipe('---\nservings: viele\n---\n\nKochen.');
    expect(warnings.map((warning) => warning.message)).toEqual([
      expect.stringContaining('Portionen „viele“'),
      expect.stringContaining('Kein Titel'),
    ]);
    expect(warnings[0]?.line).toBe(2);
  });

  it('warns about an unclosed front matter', () => {
    const { warnings } = parseRecipe('---\ntitle: A\n\nKochen.');
    expect(warnings[0]?.message).toContain('nicht mit „---“ abgeschlossen');
  });
});

describe('parseRecipe – steps, titles and tips', () => {
  it('joins consecutive lines into one step and splits at blank lines', () => {
    const { recipe } = parseRecipe(body('Wasser kochen.\nSalz zugeben.\n\nNudeln kochen.'));
    expect(recipe.steps.map(stepText)).toEqual(['Wasser kochen. Salz zugeben.', 'Nudeln kochen.']);
  });

  it('accepts a title directly above the step text and trailing "=" signs', () => {
    const { recipe } = parseRecipe(body('= Vorbereiten =\nWasser kochen.'));
    expect(recipe.steps[0]?.title).toBe('Vorbereiten');
  });

  it('gives steps without a title a null title', () => {
    expect(parseRecipe(body('Kochen.')).recipe.steps[0]?.title).toBeNull();
  });

  it('warns about a title without a step', () => {
    const { warnings } = parseRecipe(body('= Erster\n\n= Zweiter\n\nKochen.\n\n= Am Ende'));
    expect(warnings.map((warning) => warning.message)).toEqual([
      expect.stringContaining('„Erster“ ohne folgenden Schritt'),
      expect.stringContaining('„Am Ende“ ohne folgenden Schritt'),
    ]);
  });

  it('joins multi-line tips and attaches a tip directly below a step to that step', () => {
    const { recipe } = parseRecipe(body('> Teil eins\n> Teil zwei\n\nKochen.\n> Gut umrühren.'));
    expect(recipe.tips).toEqual(['Teil eins Teil zwei']);
    expect(recipe.steps[0]?.tips).toEqual(['Gut umrühren.']);
  });

  it('removes comments without splitting the step', () => {
    const { recipe } = parseRecipe(body('Wasser kochen. -- nicht zu viel\n-- ganze Zeile\nSalz zugeben.'));
    expect(recipe.steps.map(stepText)).toEqual(['Wasser kochen. Salz zugeben.']);
  });

  it('reads legacy ">>" metadata in the body', () => {
    const { recipe } = parseRecipe('>> title: Alt\n>> servings: 2\n\nKochen.');
    expect(recipe.metadata.title).toBe('Alt');
    expect(recipe.metadata.servings).toMatchObject({ min: 2, max: 2 });
  });

  it('handles Windows line endings and a byte order mark', () => {
    const { recipe, warnings } = parseRecipe('\uFEFF---\r\ntitle: A\r\n---\r\n\r\nKochen.\r\n');
    expect(warnings).toEqual([]);
    expect(recipe.steps.map(stepText)).toEqual(['Kochen.']);
  });

  it('warns about a recipe without steps', () => {
    expect(parseRecipe('---\ntitle: Leer\n---\n').warnings[0]?.message).toContain('keine Schritte');
  });
});

describe('parseRecipe – ingredients', () => {
  const ingredient = (text: string) => parseRecipe(body(text)).recipe.ingredients[0];

  it('reads amount and unit', () => {
    expect(ingredient('@Mehl{250%g} sieben.')).toEqual({
      name: 'Mehl',
      amount: { kind: 'numeric', min: 250, max: 250, source: '250' },
      unit: 'g',
      note: null,
      optional: false,
    });
  });

  it('reads multi-word names', () => {
    expect(ingredient('Mit @schwarzer Pfeffer{} würzen.')?.name).toBe('schwarzer Pfeffer');
  });

  it('reads a single word without braces and stops at punctuation', () => {
    const { recipe } = parseRecipe(body('Mit @Salz, @Pfeffer und @Muskat würzen.'));
    expect(recipe.ingredients.map((item) => [item.name, item.amount])).toEqual([
      ['Salz', null],
      ['Pfeffer', null],
      ['Muskat', null],
    ]);
  });

  it('reads an ingredient without amount', () => {
    expect(ingredient('@Salz{} zugeben.')).toMatchObject({ name: 'Salz', amount: null, unit: null });
  });

  it('reads an amount without unit', () => {
    expect(ingredient('@Eier{2} verquirlen.')).toMatchObject({ amount: { min: 2, max: 2 }, unit: null });
  });

  it('reads ranges, fractions and decimals', () => {
    expect(ingredient('@Schalotten{300-350%g}')?.amount).toMatchObject({ min: 300, max: 350 });
    expect(ingredient('@Zucker{1/2%TL}')?.amount).toMatchObject({ min: 0.5, max: 0.5, source: '1/2' });
    expect(ingredient('@Milch{1.5%l}')?.amount).toMatchObject({ min: 1.5, max: 1.5 });
  });

  it('keeps a text amount', () => {
    expect(ingredient('@Petersilie{etwas}')?.amount).toEqual({ kind: 'text', text: 'etwas' });
  });

  it('reads a note after the ingredient', () => {
    expect(ingredient('@Paprikapulver{1%EL}(edelsüß, gehäuft)')).toMatchObject({
      note: 'edelsüß, gehäuft',
      optional: false,
    });
  });

  it('marks optional ingredients and keeps the rest of the note', () => {
    expect(ingredient('@Zucker{1/2%TL}(optional)')).toMatchObject({ note: null, optional: true });
    expect(ingredient('@Chili{1}(optional, fein gehackt)')).toMatchObject({
      note: 'fein gehackt',
      optional: true,
    });
  });

  it('warns about a decimal comma', () => {
    const { warnings } = parseRecipe(body('@Milch{1,5%l}'));
    expect(warnings[0]?.message).toContain('Dezimalzahlen mit Punkt');
    expect(warnings[0]?.line).toBe(5);
  });

  it('warns about an ingredient marked twice and keeps both', () => {
    const { recipe, warnings } = parseRecipe(body('@Butter{20%g} schmelzen.\n\n@Butter{30%g} zugeben.'));
    expect(warnings[0]?.message).toContain('„Butter“ ist mehrfach mit @ markiert');
    expect(recipe.ingredients).toHaveLength(2);
  });

  it('warns about missing closing brackets and keeps the text', () => {
    const brace = parseRecipe(body('@Mehl{250%g sieben.'));
    expect(brace.warnings[0]?.message).toContain('Fehlende „}“');
    expect(brace.recipe.steps.map(stepText)).toEqual(['@Mehl{250%g sieben.']);

    const parenthesis = parseRecipe(body('@Mehl{250%g}(Type 405 sieben.'));
    expect(parenthesis.warnings[0]?.message).toContain('Fehlende „)“');
    expect(parenthesis.recipe.ingredients[0]?.note).toBeNull();
  });

  it('treats @ without a name as plain text', () => {
    const { recipe, warnings } = parseRecipe(body('Bei 180 @ 20 Minuten backen.'));
    expect(warnings).toEqual([]);
    expect(recipe.ingredients).toEqual([]);
  });
});

describe('parseRecipe – cookware and timers', () => {
  it('reads cookware with and without braces', () => {
    const { recipe } = parseRecipe(body('Im #Topf oder in der #große Pfanne{} braten.'));
    expect(recipe.steps[0]?.cookware).toEqual([{ name: 'Topf' }, { name: 'große Pfanne' }]);
  });

  it('converts timer durations to milliseconds, ranges to both bounds', () => {
    const { recipe } = parseRecipe(body('~Schmoren{2-2.5%Stunden} und ~Ruhen{30%Sekunden}.'));
    expect(recipe.steps[0]?.timers.map((timer) => [timer.minMs, timer.maxMs])).toEqual([
      [7_200_000, 9_000_000],
      [30_000, 30_000],
    ]);
  });

  it('reads unnamed timers', () => {
    const timer = parseRecipe(body('~{5%Minuten} warten.')).recipe.steps[0]?.timers[0];
    expect(timer).toMatchObject({ name: null, minMs: 300_000 });
  });

  it('accepts abbreviated units', () => {
    const timer = parseRecipe(body('~Ofen{20%Min.}')).recipe.steps[0]?.timers[0];
    expect(timer?.minMs).toBe(1_200_000);
  });

  it('warns about an unknown unit or invalid duration and keeps the text', () => {
    const unit = parseRecipe(body('~Ofen{20%Tage}'));
    expect(unit.warnings[0]?.message).toContain('unbekannte Zeiteinheit „Tage“');
    expect(unit.recipe.steps[0]?.timers).toEqual([]);

    const duration = parseRecipe(body('~Ofen{lange%Minuten}'));
    expect(duration.warnings[0]?.message).toContain('Dauer „lange“');
  });
});

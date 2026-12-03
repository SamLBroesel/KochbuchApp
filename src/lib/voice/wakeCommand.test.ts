import { describe, expect, it } from 'vitest';
import { WakeCommandSession } from './wakeCommand';
import { textAfterWakePhrase } from './wakeWord';

describe('textAfterWakePhrase', () => {
  it.each([
    ['hey koch weiter', 'weiter'],
    ['Hey Koch, wie viel Mehl?', 'wie viel mehl'],
    ['das wasser kocht harry koch zurück', 'zurück'],
    ['hey koch', ''],
    ['herr die koch timer zehn minuten für die nudeln', 'timer zehn minuten für die nudeln'],
  ])('"%s" → "%s"', (text, after) => {
    expect(textAfterWakePhrase(text)).toBe(after);
  });

  it('returns null without the wake phrase', () => {
    expect(textAfterWakePhrase('der koch sagt weiter')).toBeNull();
  });
});

describe('WakeCommandSession', () => {
  it('wakes on a partial result and takes the command from the same utterance', () => {
    const session = new WakeCommandSession(5000);
    expect(session.partial('hey', 0)).toEqual([]);
    expect(session.partial('hey koch', 100)).toEqual([{ type: 'wake' }]);
    expect(session.partial('hey koch wei', 200)).toEqual([]);
    expect(session.final('hey koch weiter', 400)).toEqual([{ type: 'command', text: 'weiter' }]);
    expect(session.awake).toBe(false);
  });

  it('wakes on a final result if no partial result showed the wake phrase', () => {
    const session = new WakeCommandSession(5000);
    expect(session.final('hey koch zurück', 0)).toEqual([
      { type: 'wake' },
      { type: 'command', text: 'zurück' },
    ]);
  });

  it('takes the next utterance as command after a pause', () => {
    const session = new WakeCommandSession(5000);
    session.partial('hey koch', 0);
    expect(session.final('hey koch', 300)).toEqual([]);
    expect(session.awake).toBe(true);
    expect(session.partial('was brauche', 2000)).toEqual([]);
    expect(session.final('was brauche ich', 2500)).toEqual([{ type: 'command', text: 'was brauche ich' }]);
  });

  it('ignores speech without the wake phrase while asleep', () => {
    const session = new WakeCommandSession(5000);
    expect(session.partial('weiter', 0)).toEqual([]);
    expect(session.final('weiter', 100)).toEqual([]);
  });

  it('times out when no command follows', () => {
    const session = new WakeCommandSession(5000);
    session.final('hey koch', 0);
    expect(session.tick(4999)).toEqual([]);
    expect(session.tick(5000)).toEqual([{ type: 'timeout' }]);
    expect(session.awake).toBe(false);
    expect(session.final('weiter', 6000)).toEqual([]);
  });

  it('extends the wait while the user is still talking', () => {
    const session = new WakeCommandSession(5000);
    session.final('hey koch', 0);
    session.partial('wie viel', 4000);
    expect(session.tick(6000)).toEqual([]);
  });

  it('does not act when Vosk revises the wake phrase away', () => {
    const session = new WakeCommandSession(5000);
    session.partial('hey koch', 0);
    expect(session.final('der koch weiß es', 300)).toEqual([]);
    expect(session.awake).toBe(true);
  });

  it('forgets everything on reset', () => {
    const session = new WakeCommandSession(5000);
    session.partial('hey koch', 0);
    session.reset();
    expect(session.awake).toBe(false);
    expect(session.final('weiter', 100)).toEqual([]);
  });
});

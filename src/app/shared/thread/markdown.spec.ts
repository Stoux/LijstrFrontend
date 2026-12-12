import { describe, expect, it } from 'vitest';
import { mentionQuery, parseMarkdown, plainText } from './markdown';

describe('parseMarkdown', () => {
  it('reads bold, italic, spoilers and mentions', () => {
    expect(parseMarkdown('**ja** en *nee* @fleur ||Bruce leeft||')).toEqual([
      { t: 'b', c: [{ t: 'text', v: 'ja' }] },
      { t: 'text', v: ' en ' },
      { t: 'i', c: [{ t: 'text', v: 'nee' }] },
      { t: 'text', v: ' ' },
      { t: 'mention', v: 'fleur' },
      { t: 'text', v: ' ' },
      { t: 'spoiler', c: [{ t: 'text', v: 'Bruce leeft' }] },
    ]);
  });

  it('nests marks inside a spoiler', () => {
    expect(parseMarkdown('||de **dader**||')).toEqual([
      {
        t: 'spoiler',
        c: [
          { t: 'text', v: 'de ' },
          { t: 'b', c: [{ t: 'text', v: 'dader' }] },
        ],
      },
    ]);
  });

  it('keeps unclosed marks and e-mail addresses as text', () => {
    expect(parseMarkdown('2 * 3 en a@b.nl')).toEqual([{ t: 'text', v: '2 * 3 en a@b.nl' }]);
    expect(parseMarkdown('**open')).toEqual([{ t: 'text', v: '**open' }]);
  });

  it('does not close a mark across lines', () => {
    expect(parseMarkdown('*a\nb*')).toEqual([
      { t: 'text', v: '*a' },
      { t: 'br' },
      { t: 'text', v: 'b*' },
    ]);
  });

  it('reads italic with bold inside', () => {
    expect(parseMarkdown('*heel **erg** goed*')).toEqual([
      {
        t: 'i',
        c: [
          { t: 'text', v: 'heel ' },
          { t: 'b', c: [{ t: 'text', v: 'erg' }] },
          { t: 'text', v: ' goed' },
        ],
      },
    ]);
  });
});

describe('plainText', () => {
  it('drops the marks and blanks spoilers', () => {
    expect(plainText('**Top**, ||hij sterft||\n@joris')).toBe('Top, … @joris');
  });
});

describe('mentionQuery', () => {
  it('finds the @word before the caret', () => {
    expect(mentionQuery('hoi @fl', 7)).toEqual({ start: 4, query: 'fl' });
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' });
  });

  it('ignores e-mail addresses and finished words', () => {
    expect(mentionQuery('a@b', 3)).toBeNull();
    expect(mentionQuery('@fleur ', 7)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { orderReactions, toggleReaction } from './reactions';

describe('orderReactions', () => {
  it('puts the fixed row first in its order, then free picks by count', () => {
    const list = [
      { emoji: '🍿', count: 1, mine: false },
      { emoji: '😂', count: 1, mine: false },
      { emoji: '👏', count: 4, mine: false },
      { emoji: '🔥', count: 2, mine: true },
      { emoji: '😴', count: 0, mine: false },
    ];
    expect(orderReactions(list).map((r) => r.emoji)).toEqual(['🔥', '😂', '👏', '🍿']);
  });
});

describe('toggleReaction', () => {
  it('adds yours, then takes it away again', () => {
    const on = toggleReaction([{ emoji: '🔥', count: 2, mine: false }], '🔥');
    expect(on).toEqual([{ emoji: '🔥', count: 3, mine: true }]);
    expect(toggleReaction(on, '🔥')).toEqual([{ emoji: '🔥', count: 2, mine: false }]);
  });

  it('adds a new emoji and drops one that reaches zero', () => {
    const added = toggleReaction([], '🤯');
    expect(added).toEqual([{ emoji: '🤯', count: 1, mine: true }]);
    expect(toggleReaction(added, '🤯')).toEqual([]);
  });
});

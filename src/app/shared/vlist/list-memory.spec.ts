import { ListMemory } from './list-memory';

describe('ListMemory', () => {
  const place = { key: 42, index: 7, delta: -12, viewKey: 'hybrid|title', scrollLeft: 0 };

  it('gives a place back once, for the same view', () => {
    const memory = new ListMemory();
    memory.save('films', place);

    expect(memory.take('films', 'hybrid|title')).toEqual(place);
    expect(memory.take('films', 'hybrid|title')).toBeUndefined();
  });

  it('forgets the place when the view changed', () => {
    const memory = new ListMemory();
    memory.save('films', place);

    expect(memory.take('films', 'grid|title')).toBeUndefined();
    expect(memory.take('films', 'hybrid|title')).toBeUndefined();
  });
});

import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';
import { ReviewerPicker } from './reviewer-picker';

const user = (id: number, displayName: string) => ({
  id,
  username: displayName.toLowerCase(),
  displayName,
  initials: displayName[0],
});

async function setup(selected: number[]) {
  TestBed.configureTestingModule({
    providers: [provideTransloco({ config: { availableLangs: ['nl'], defaultLang: 'nl' } })],
  });
  const fixture = TestBed.createComponent(ReviewerPicker);
  fixture.componentRef.setInput('options', [
    { user: user(2, 'Anna'), open: 3 },
    { user: user(3, 'Bert'), open: 40 },
  ]);
  fixture.componentRef.setInput('selected', selected);
  const saved: number[][] = [];
  let closed = 0;
  fixture.componentInstance.save.subscribe((ids) => saved.push(ids));
  fixture.componentInstance.closed.subscribe(() => closed++);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const boxes = () => [...host.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
  const done = () => host.querySelectorAll('button')[2] as HTMLButtonElement;
  return { fixture, host, saved, boxes, done, closed: () => closed };
}

describe('ReviewerPicker', () => {
  it('starts from the current pick and emits a changed one once', async () => {
    const { fixture, saved, boxes, done, closed } = await setup([2]);
    expect(boxes().map((b) => b.checked)).toEqual([true, false]);

    boxes()[1].click();
    await fixture.whenStable();
    done().click();

    expect(saved).toEqual([[2, 3]]);
    expect(closed()).toBe(1);
  });

  it('closes without saving when nothing changed', async () => {
    const { saved, done, closed } = await setup([2]);
    done().click();
    expect(saved).toEqual([]);
    expect(closed()).toBe(1);
  });

  it('shows "N achter" only from 20 open', async () => {
    const { host } = await setup([]);
    // no translations loaded here: the key shows where the text goes
    const rows = [...host.querySelectorAll('li')].map((li) => li.textContent ?? '');
    expect(rows[0]).not.toContain('picker.behind');
    expect(rows[1]).toContain('picker.behind');
  });
});

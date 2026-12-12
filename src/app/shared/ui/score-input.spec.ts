import { TestBed } from '@angular/core/testing';
import { ScoreInput, nudgeScore } from './score-input';

describe('ScoreInput', () => {
  it('nudges within 1-10, starting at 7 without a score', () => {
    expect(nudgeScore(null, 0.1)).toBe(7.1);
    expect(nudgeScore(9.95, 1)).toBe(10);
    expect(nudgeScore(1.0, -0.1)).toBe(1);
    expect(nudgeScore(7.2, -0.1)).toBe(7.1);
  });

  it('shows the score in its colour and sets whole numbers in quick mode', async () => {
    const fixture = TestBed.createComponent(ScoreInput);
    fixture.componentRef.setInput('mode', 'quick');
    fixture.componentRef.setInput('value', null);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('output')?.textContent?.trim()).toBe('–');

    const eight = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === '8');
    eight?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe(8);
    expect(host.querySelector('output')?.textContent?.trim()).toBe('8.0');
    expect((host.querySelector('output') as HTMLElement).style.color).toContain('oklch');
  });
});

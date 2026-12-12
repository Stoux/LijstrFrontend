import { daysLeft } from '../../admin/invites-section';
import { slugify } from '../../admin/groups-section';
import { inviteToken } from '../../account/auth/invite-entry-page';
import { strengthSegments } from '../../account/auth/password-rules';
import { monogram } from './monogram';

describe('small helpers', () => {
  it('builds a group badge', () => {
    expect(monogram('De Lijstr OG')).toBe('OG');
    expect(monogram('Seriefanaten')).toBe('SE');
    expect(monogram('De Filmclub Utrecht')).toBe('FU');
  });

  it('reads the token from an invite link or a bare token', () => {
    expect(inviteToken('https://lijstr.nl/uitnodiging/abc123XYZ?x=1')).toBe('abc123XYZ');
    expect(inviteToken('  abc123XYZ ')).toBe('abc123XYZ');
    expect(inviteToken('hallo daar')).toBeNull();
  });

  it('slugs group names', () => {
    expect(slugify('Café Série-fanaten!')).toBe('cafe-serie-fanaten');
  });

  it('counts invite days left, rounding up', () => {
    const now = Date.parse('2026-12-12T10:00:00Z');
    expect(daysLeft('2026-12-13T09:00:00Z', now)).toBe(1);
    expect(daysLeft('2026-12-26T10:00:00Z', now)).toBe(14);
    expect(daysLeft('2026-12-01T10:00:00Z', now)).toBe(0);
  });

  it('fills a strength segment per 3 characters', () => {
    expect(strengthSegments('abcdefg')).toEqual([true, true, false, false]);
  });
});

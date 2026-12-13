import { adminConnections } from '../core/api/fn/admin/admin-connections';
import { adminDuplicateTitles } from '../core/api/fn/admin/admin-duplicate-titles';
import { adminFeedback } from '../core/api/fn/admin/admin-feedback';
import { adminJobs } from '../core/api/fn/admin/admin-jobs';
import { adminListGroups } from '../core/api/fn/admin/admin-list-groups';
import { adminListInvites } from '../core/api/fn/admin/admin-list-invites';
import { adminListUnmatchedTitles } from '../core/api/fn/admin/admin-list-unmatched-titles';
import { adminListUsers } from '../core/api/fn/admin/admin-list-users';
import { adminMemes } from '../core/api/fn/admin/admin-memes';
import { adminQuotes } from '../core/api/fn/admin/admin-quotes';
import { adminListEpisodeOrderSuggestions } from '../core/api/fn/shows/admin-list-episode-order-suggestions';
import { type Preload, preloadAll } from '../core/preload';

/** The Feedback section opens on "nieuw". */
export const FEEDBACK_FIRST = { status: 'new' };
/** Niet gematcht lists the open ones. */
export const UNMATCHED_OPEN = { open: true };

/** Each section's first calls, the same ones the section makes (audit pages by hand). */
const CALLS: Record<string, (p: Preload) => Promise<unknown>[]> = {
  gebruikers: (p) => [p.start(adminListUsers, {})],
  uitnodigingen: (p) => [p.start(adminListInvites, {}), p.start(adminListGroups, {})],
  groep: (p) => [p.start(adminListGroups, {}), p.start(adminListUsers, {})],
  quotes: (p) => [p.start(adminQuotes, {}), p.start(adminMemes, {})],
  'niet-gematcht': (p) => [p.start(adminListUnmatchedTitles, UNMATCHED_OPEN)],
  titels: (p) => [p.start(adminDuplicateTitles, {})],
  volgorde: (p) => [p.start(adminListEpisodeOrderSuggestions, {})],
  koppelingen: (p) => [p.start(adminConnections, {})],
  jobs: (p) => [p.start(adminJobs, {})],
  feedback: (p) => [p.start(adminFeedback, FEEDBACK_FIRST)],
};

/** An admin section opens filled in; no slug is the first section (Gebruikers). */
export const preloadAdmin = preloadAll(
  (preload, route) => CALLS[route.paramMap.get('section') ?? 'gebruikers']?.(preload) ?? [],
);

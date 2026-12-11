import type { CatalogData } from '../data/catalogClient';
import type { Strings } from '../i18n/strings';
import { isEligible, type Platform } from './eligibility';
import type { FeedFilter } from './filters';

/** Message for an empty feed: web without any playable trailer, the unfiltered feed, or a filter. */
export function emptyMessage(copy: Strings, data: CatalogData, filter: FeedFilter, platform: Platform): string {
  if (platform === 'web' && !data.catalog.games.some((g) => isEligible(g, data.prices, 'web'))) return copy.webPlaybackSoon;
  return filter.kind === 'all' ? copy.noGames : copy.noMatches;
}

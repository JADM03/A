/** A store the cart can be taken to. 'guided' walks the user through the store's own pages. */
export interface StoreCartProvider {
  readonly name: string;
  readonly mode: 'guided' | 'direct';
  gamePageUrl(appid: number): string;
  cartUrl(): string;
  isAllowedUrl(url: string): boolean;
}

const STEAM_DOMAINS = ['steampowered.com', 'steamcommunity.com', 'steamstatic.com'];

function isSteamHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return STEAM_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

export const steamGuided: StoreCartProvider = {
  name: 'Steam',
  mode: 'guided',
  gamePageUrl: (appid) => `https://store.steampowered.com/app/${appid}/`,
  cartUrl: () => 'https://store.steampowered.com/cart/',
  isAllowedUrl(url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    return parsed.protocol === 'https:' && parsed.username === '' && parsed.password === '' && isSteamHost(parsed.hostname);
  },
};

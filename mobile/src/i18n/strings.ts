export type Language = 'en' | 'es';

export const en = {
  free: 'Free to play',
  comingSoon: 'Coming soon',
  trailerUnavailable: 'Trailer unavailable',
  noMatches: 'No games match this filter',
  noGames: 'No games available right now',
  webPlaybackSoon: 'Web playback is coming soon. Open the app on Android or iOS with Expo Go.',
  loadError: 'Could not load games',
  retry: 'Retry',
  notFound: 'Game not found',
  back: 'Back',
  gameDetails: 'Game details',
  addToCart: 'Add to cart',
  removeFromCart: 'Remove from cart',
  inCart: 'In cart',
  cart: 'Cart',
  settings: 'Settings',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  reviews: (n: number) => `${n} reviews`,
  cartEmpty: 'Your cart is empty',
  cartEmptyHint: 'Double tap a trailer or use the cart button to add games.',
  addedAt: (price: string) => `Added at ${price}`,
  carried: 'Taken to Steam',
  estimatedTotal: 'Estimated total',
  noPriceInRegion: (n: number) => (n === 1 ? '1 game without a price in your region' : `${n} games without a price in your region`),
  takeToSteam: 'Take to Steam',
  close: 'Close',
  next: 'Next',
  goToSteamCart: 'Go to Steam cart',
  steamCart: 'Steam cart',
  gameProgress: (i: number, n: number) => `Game ${i} of ${n}`,
  openOnSteam: 'Open on Steam',
  steamHint: 'Add each game to your Steam cart, then press Next.',
  chips: { all: 'For you', sale: 'On sale', new: 'New', upcoming: 'Coming soon' },
};

export type Strings = typeof en;

export const es: Strings = {
  free: 'Gratis',
  comingSoon: 'Próximamente',
  trailerUnavailable: 'Tráiler no disponible',
  noMatches: 'Ningún juego coincide con este filtro',
  noGames: 'No hay juegos disponibles ahora mismo',
  webPlaybackSoon: 'La reproducción en la web llegará pronto. Abre la app en Android o iOS con Expo Go.',
  loadError: 'No se pudieron cargar los juegos',
  retry: 'Reintentar',
  notFound: 'Juego no encontrado',
  back: 'Volver',
  gameDetails: 'Detalles del juego',
  addToCart: 'Añadir al carrito',
  removeFromCart: 'Quitar del carrito',
  inCart: 'En el carrito',
  cart: 'Carrito',
  settings: 'Ajustes',
  soundOn: 'Sonido activado',
  soundOff: 'Sonido desactivado',
  reviews: (n: number) => `${n} reseñas`,
  cartEmpty: 'Tu carrito está vacío',
  cartEmptyHint: 'Toca dos veces un tráiler o usa el botón del carrito para añadir juegos.',
  addedAt: (price: string) => `Añadido a ${price}`,
  carried: 'Llevado a Steam',
  estimatedTotal: 'Total estimado',
  noPriceInRegion: (n: number) => (n === 1 ? '1 juego sin precio en tu región' : `${n} juegos sin precio en tu región`),
  takeToSteam: 'Llevar a Steam',
  close: 'Cerrar',
  next: 'Siguiente',
  goToSteamCart: 'Ir al carrito de Steam',
  steamCart: 'Carrito de Steam',
  gameProgress: (i: number, n: number) => `Juego ${i} de ${n}`,
  openOnSteam: 'Abrir en Steam',
  steamHint: 'Añade cada juego a tu carrito de Steam y pulsa Siguiente.',
  chips: { all: 'Para ti', sale: 'Ofertas', new: 'Nuevos', upcoming: 'Próximamente' },
};

export function stringsFor(lang: Language): Strings {
  return lang === 'es' ? es : en;
}

export function detectLanguage(languageCode: string | null | undefined): Language {
  return languageCode?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

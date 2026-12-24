/** The world's ports as the game has them: real places, each with roughly how much traffic it draws, 1 to 3. */

export interface Port {
  id: string;
  name: string;
  country: string;
  lng: number;
  lat: number;
  traffic: number;
}

type PortRow = readonly [name: string, country: string, lng: number, lat: number, traffic: number];

const ROWS: readonly PortRow[] = [
  // Europe
  ['Rotterdam', 'NL', 4.3, 51.9, 3],
  ['London', 'GB', 0.1, 51.5, 3],
  ['Hamburg', 'DE', 9.9, 53.5, 3],
  ['Bergen', 'NO', 5.3, 60.4, 1],
  ['Stockholm', 'SE', 18.1, 59.3, 1],
  ['Gdańsk', 'PL', 18.7, 54.4, 1],
  ['Saint Petersburg', 'RU', 30.2, 59.9, 2],
  ['Reykjavík', 'IS', -21.9, 64.1, 1],
  ['Dublin', 'IE', -6.2, 53.3, 1],
  ['Lisbon', 'PT', -9.1, 38.7, 2],
  ['Barcelona', 'ES', 2.2, 41.4, 2],
  ['Genoa', 'IT', 8.9, 44.4, 2],
  ['Piraeus', 'GR', 23.6, 37.9, 2],
  ['Istanbul', 'TR', 29, 41, 2],
  ['Odesa', 'UA', 30.7, 46.5, 1],
  // Africa
  ['Alexandria', 'EG', 29.9, 31.2, 2],
  ['Algiers', 'DZ', 3.1, 36.8, 1],
  ['Casablanca', 'MA', -7.6, 33.6, 1],
  ['Dakar', 'SN', -17.4, 14.7, 1],
  ['Abidjan', 'CI', -4, 5.3, 1],
  ['Lagos', 'NG', 3.4, 6.4, 2],
  ['Luanda', 'AO', 13.2, -8.8, 1],
  ['Cape Town', 'ZA', 18.4, -33.9, 2],
  ['Durban', 'ZA', 31, -29.9, 2],
  ['Mombasa', 'KE', 39.7, -4.1, 2],
  ['Djibouti', 'DJ', 43.1, 11.6, 1],
  ['Toamasina', 'MG', 49.4, -18.1, 1],
  ['Port Louis', 'MU', 57.5, -20.2, 1],
  // Asia
  ['Jeddah', 'SA', 39.2, 21.5, 2],
  ['Dubai', 'AE', 55.3, 25.3, 2],
  ['Karachi', 'PK', 67, 24.8, 2],
  ['Mumbai', 'IN', 72.8, 18.9, 3],
  ['Colombo', 'LK', 79.9, 6.9, 2],
  ['Chennai', 'IN', 80.3, 13.1, 2],
  ['Chittagong', 'BD', 91.8, 22.3, 1],
  ['Yangon', 'MM', 96.2, 16.8, 1],
  ['Bangkok', 'TH', 100.5, 13.6, 2],
  ['Singapore', 'SG', 103.8, 1.3, 3],
  ['Jakarta', 'ID', 106.8, -6.1, 2],
  ['Ho Chi Minh City', 'VN', 106.7, 10.7, 2],
  ['Manila', 'PH', 121, 14.6, 2],
  ['Hong Kong', 'HK', 114.2, 22.3, 3],
  ['Shanghai', 'CN', 121.5, 31.2, 3],
  ['Tianjin', 'CN', 117.7, 39, 2],
  ['Busan', 'KR', 129, 35.1, 2],
  ['Yokohama', 'JP', 139.6, 35.4, 3],
  ['Vladivostok', 'RU', 131.9, 43.1, 1],
  // Oceania
  ['Darwin', 'AU', 130.8, -12.5, 1],
  ['Fremantle', 'AU', 115.7, -32.1, 1],
  ['Melbourne', 'AU', 144.9, -37.8, 2],
  ['Sydney', 'AU', 151.2, -33.9, 2],
  ['Brisbane', 'AU', 153.1, -27.4, 1],
  ['Auckland', 'NZ', 174.8, -36.8, 2],
  ['Port Moresby', 'PG', 147.2, -9.5, 1],
  ['Suva', 'FJ', 178.4, -18.1, 1],
  ['Nouméa', 'NC', 166.4, -22.3, 1],
  ['Papeete', 'PF', -149.6, -17.5, 1],
  ['Apra Harbor', 'GU', 144.7, 13.5, 1],
  ['Honolulu', 'US', -157.9, 21.3, 2],
  // North America
  ['Anchorage', 'US', -149.9, 61.2, 1],
  ['Vancouver', 'CA', -123.1, 49.3, 2],
  ['San Francisco', 'US', -122.4, 37.8, 2],
  ['Los Angeles', 'US', -118.2, 33.7, 3],
  ['Veracruz', 'MX', -96.1, 19.2, 1],
  ['Panama City', 'PA', -79.5, 9, 2],
  ['Havana', 'CU', -82.4, 23.1, 1],
  ['Kingston', 'JM', -76.8, 18, 1],
  ['San Juan', 'PR', -66.1, 18.5, 1],
  ['New Orleans', 'US', -90.1, 29.9, 2],
  ['Miami', 'US', -80.2, 25.8, 2],
  ['New York', 'US', -74, 40.7, 3],
  ['Halifax', 'CA', -63.6, 44.6, 1],
  // South America
  ['Cartagena', 'CO', -75.5, 10.4, 1],
  ['Belém', 'BR', -48.5, -1.4, 1],
  ['Recife', 'BR', -34.9, -8.1, 1],
  ['Santos', 'BR', -46.3, -24, 2],
  ['Buenos Aires', 'AR', -58.4, -34.6, 2],
  ['Valparaíso', 'CL', -71.6, -33, 1],
  ['Callao', 'PE', -77.1, -12, 1],
  ['Guayaquil', 'EC', -79.9, -2.2, 1],
];

/** A port's name as an id: lower case, no accents, words joined with dashes. */
const idOf = (name: string): string => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll(' ', '-');

export const PORTS: readonly Port[] = ROWS.map(([name, country, lng, lat, traffic]) => ({
  ...{ id: idOf(name), name, country, lng, lat, traffic },
}));

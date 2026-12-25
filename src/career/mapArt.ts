/** Draws the world map of the career: East Asia with a pin for each destination, and Las Vegas in a box of its own. */
import type { Career } from './career';
import { destinationAccess } from './depth';
import { DESTINATIONS } from './world';

/** Longitude and latitude to a place in the picture. The destinations in world.ts use the same scale. */
const at = ([lon, lat]: number[]): string => `${((lon - 90) * 6.4).toFixed(1)} ${((42 - lat) * 5.2 + 10).toFixed(1)}`;
const shape = (points: number[][]): string => `M${points.map(at).join('L')}Z`;

// Coastlines, drawn roughly. They are there to place the cities, not to be exact.
const LAND: number[][][] = [
  // The mainland, from the north-east round to the Malay peninsula and up the west side.
  [[89, 44.5], [131, 44.5], [130.5, 42.5], [129.5, 41], [127.5, 39.8], [129.4, 37], [129.3, 35.2], [126.5, 34.4], [126.3, 36.8], [125, 38], [124.5, 39.8], [121.5, 39], [122, 40.5], [118, 39], [119, 37.3], [122.5, 37.2], [119.5, 35], [121.8, 31.5], [121.5, 28.5], [119, 25.5], [116.5, 23], [113.5, 22], [110.5, 21.2], [108.3, 21.6], [106, 19.5], [108.8, 15.5], [109.2, 11.8], [106.5, 10], [104.8, 8.8], [104.9, 10.3], [102.5, 12], [100.8, 13.3], [99.8, 11.5], [100.2, 8.5], [102.3, 6.2], [103.4, 4], [104.2, 1.4], [103.4, 1.4], [101.3, 3], [100.3, 6], [98.3, 8.2], [98.6, 12], [97.6, 16.5], [95.5, 16], [92, 21], [89, 22]],
  // Japan: the main island, then the smaller ones.
  [[130.9, 34], [132.5, 35.5], [136, 36.6], [139.5, 38.5], [141.5, 41], [142, 39], [141, 36.5], [140, 35.3], [137, 34.6], [135.2, 34.3], [132, 33.8]],
  [[130, 33.5], [131.8, 33.4], [131.5, 31.3], [130.3, 31.4]],
  [[140.5, 42], [141.5, 43.2], [142, 45.2], [145, 43.8], [143.3, 42.2]],
  [[132.5, 33.9], [134.5, 34.2], [134.2, 33.2], [132.8, 33]],
  // Taiwan, Hainan, Luzon, Borneo and Sumatra.
  [[121, 25.3], [122, 24.8], [121, 22], [120.1, 23]],
  [[108.7, 19.2], [110.5, 20], [111, 19.2], [109.5, 18.3]],
  [[120.3, 18.5], [122.2, 18.4], [121.6, 15.5], [124, 13], [122, 13.8], [120.2, 14.5], [120, 16.3]],
  [[109.3, 1.8], [111.5, 3], [114, 4.8], [117, 7], [119, 5], [117.8, 1], [116, -3], [111, -3], [109.3, 0]],
  [[95.3, 5.5], [98, 3.5], [100.5, 1.5], [103, -1], [104.5, -3], [102, -3.5], [98.5, 0.5], [95.3, 4]],
];

/** Where each city's name goes, so the names do not sit on top of each other. */
const LABEL: Record<string, [dx: number, dy: number, anchor: string]> = {
  sg: [11, 4, 'start'],
  kl: [11, -3, 'start'],
  bk: [-11, 4, 'end'],
  tp: [11, 8, 'start'],
  hk: [2, -11, 'middle'],
  se: [11, 4, 'start'],
  mo: [-10, 10, 'end'],
  sh: [11, 4, 'start'],
  tk: [0, 20, 'middle'],
  lv: [0, 22, 'middle'],
};

/** `chosen` is the code of the destination that is open on the screen, if any. */
export function mapSvg(career: Career, chosen = ''): string {
  const home = DESTINATIONS[0];
  const parts: string[] = [];
  parts.push(`<rect width="430" height="245" fill="#bcd9e6"/><rect width="430" height="245" fill="url(#sea)"/>`);
  parts.push(`<path d="${LAND.map(shape).join('')}" fill="#e9dfc2" stroke="#b9a877" stroke-width="1.2" stroke-linejoin="round"/>`);
  // Las Vegas is far to the east, so it is shown in a box.
  parts.push(`<rect x="356" y="58" width="72" height="72" rx="6" fill="#bcd9e6" stroke="#5c3a22" stroke-width="1.5"/><path d="M372 58h56v72h-40q-10-20-8-38t-8-34z" fill="#e9dfc2" stroke="#b9a877" stroke-width="1.2"/><text x="392" y="70" text-anchor="middle" class="map-note">across the Pacific</text>`);

  for (const d of DESTINATIONS.slice(1)) {
    if (!destinationAccess(career, d).open) continue;
    // Routes from home. The one to Las Vegas leaves the map on the right.
    const to = d.code === 'lv' ? `428 ${d.y + 60}` : `${d.x} ${d.y}`;
    parts.push(`<path d="M${home.x} ${home.y}Q${(home.x + d.x) / 2 + 30} ${(home.y + d.y) / 2 + 10} ${to}" fill="none" stroke="#8c1610" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.55"/>`);
  }
  for (const d of DESTINATIONS) {
    const open = destinationAccess(career, d).open;
    const [dx, dy, anchor] = LABEL[d.code] ?? [11, 4, 'start'];
    const wins = career.cityWins[d.code] ?? 0;
    parts.push(
      `<g class="map-pin${open ? '' : ' locked'}${d.code === chosen ? ' chosen' : ''}" data-city="${d.code}" role="button" tabindex="0" aria-label="${d.city}${open ? '' : ', locked'}">` +
        `<circle cx="${d.x}" cy="${d.y}" r="10" fill="transparent"/>` +
        `<circle cx="${d.x}" cy="${d.y}" r="${d === home ? 8 : 6.5}" class="dot"/>` +
        (wins > 0 ? `<circle cx="${d.x}" cy="${d.y}" r="2.6" fill="#f1dc9c"/>` : '') +
        `<text x="${d.x + dx}" y="${d.y + dy}" text-anchor="${anchor}">${d.city}</text></g>`,
    );
  }
  return `<svg viewBox="0 0 430 245" role="img" aria-label="World map"><defs><radialGradient id="sea" cx="0.5" cy="0.5" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.25"/><stop offset="1" stop-color="#2a5a7a" stop-opacity="0.25"/></radialGradient></defs>${parts.join('')}</svg>`;
}

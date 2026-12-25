import { GLYPHS } from './glyphs.generated';
import { GREEN, JOKER, RED, WHITE, bonusGroup, bonusNumber, isBonus, isDot, isDragon, isWind, EAST } from '../engine/tiles';

const INK = '#1b2230';
const R = '#b4231c';
const G = '#17663a';
const B = '#1c3f8f';
const P = '#6b3a8c';
const GOLD = '#b8892b';

const WIND_GLYPH = ['東', '南', '西', '北'];
const BONUS_GLYPH = ['梅', '蘭', '菊', '竹', '春', '夏', '秋', '冬', '貓', '鼠', '雞', '蟲', '琴', '棋', '書', '畫'];
const BONUS_COLOUR = [R, B, G, P];

/** A glyph outline placed with its centre on (cx, cy) and `size` units across. */
export function glyph(ch: string, cx: number, cy: number, size: number, fill: string): string {
  const s = size / 100;
  return `<path d="${GLYPHS[ch]}" fill="${fill}" transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${s})"/>`;
}

/** One engraved dot: a coloured disc with a carved ring and centre. */
function dot(cx: number, cy: number, r: number, colour: string): string {
  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colour}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.66}" fill="none" stroke="#fbf6e6" stroke-width="${r * 0.2}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.24}" fill="#fbf6e6"/>`
  );
}

function bigDot(): string {
  let petals = '';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    petals += `<circle cx="${(30 + Math.cos(a) * 11.5).toFixed(2)}" cy="${(40 + Math.sin(a) * 11.5).toFixed(2)}" r="2.6" fill="#fbf6e6"/>`;
  }
  return (
    `<circle cx="30" cy="40" r="21" fill="${G}"/>` +
    `<circle cx="30" cy="40" r="17.5" fill="none" stroke="#fbf6e6" stroke-width="1.6"/>` +
    `<circle cx="30" cy="40" r="15.5" fill="${B}"/>` +
    petals +
    `<circle cx="30" cy="40" r="7.5" fill="${R}"/>` +
    `<circle cx="30" cy="40" r="4.6" fill="none" stroke="#fbf6e6" stroke-width="1.3"/>` +
    `<circle cx="30" cy="40" r="1.6" fill="#fbf6e6"/>`
  );
}

function dotsFace(n: number): string {
  switch (n) {
    case 1:
      return bigDot();
    case 2:
      return dot(30, 22, 12.5, G) + dot(30, 58, 12.5, B);
    case 3:
      return dot(15, 17, 9.5, B) + dot(30, 40, 9.5, R) + dot(45, 63, 9.5, G);
    case 4:
      return dot(17, 22, 10.5, B) + dot(43, 22, 10.5, G) + dot(17, 58, 10.5, G) + dot(43, 58, 10.5, B);
    case 5:
      return dot(15, 18, 9, B) + dot(45, 18, 9, G) + dot(30, 40, 9, R) + dot(15, 62, 9, G) + dot(45, 62, 9, B);
    case 6:
      return dot(17, 15, 9, G) + dot(43, 15, 9, G) + dot(17, 42, 9, R) + dot(43, 42, 9, R) + dot(17, 64, 9, R) + dot(43, 64, 9, R);
    case 7:
      return (
        dot(13, 11, 6.8, G) + dot(30, 19, 6.8, G) + dot(47, 27, 6.8, G) +
        dot(18, 46, 8, R) + dot(42, 46, 8, R) + dot(18, 66, 8, R) + dot(42, 66, 8, R)
      );
    case 8: {
      let s = '';
      for (const y of [12.5, 30.8, 49.2, 67.5]) s += dot(18, y, 7.8, B) + dot(42, y, 7.8, B);
      return s;
    }
    default: {
      let s = '';
      [G, R, B].forEach((c, row) => {
        for (const x of [13, 30, 47]) s += dot(x, 16 + row * 24, 7.6, c);
      });
      return s;
    }
  }
}

function whiteDragon(): string {
  let studs = '';
  for (const [x, y] of [[12, 13], [48, 13], [12, 67], [48, 67]]) studs += `<rect x="${x - 2.4}" y="${y - 2.4}" width="4.8" height="4.8" fill="${B}"/>`;
  return (
    `<rect x="9" y="10" width="42" height="60" rx="3" fill="none" stroke="${B}" stroke-width="3.2"/>` +
    `<rect x="15" y="16" width="30" height="48" rx="1.5" fill="none" stroke="${B}" stroke-width="1.2"/>` +
    studs
  );
}

function corner(text: string, colour: string): string {
  return `<text x="5" y="13" font-family="Georgia, 'Times New Roman', serif" font-size="11" font-weight="700" fill="${colour}">${text}</text>`;
}

/** Inner SVG for a tile face on a 60 by 80 canvas. */
export function faceMarkup(kind: number, hints: boolean): string {
  if (isDot(kind)) return dotsFace(kind + 1) + (hints && kind > 0 ? corner(String(kind + 1), 'rgba(27,34,48,.55)') : '');
  if (isWind(kind)) return glyph(WIND_GLYPH[kind - EAST], 30, 41, 54, INK) + (hints ? corner('ESWN'[kind - EAST], R) : '');
  if (isDragon(kind)) {
    if (kind === RED) return glyph('中', 30, 40, 56, R) + (hints ? corner('R', R) : '');
    if (kind === GREEN) return glyph('發', 30, 41, 54, G) + (hints ? corner('G', G) : '');
    if (kind === WHITE) return whiteDragon();
  }
  if (kind === JOKER) {
    return (
      `<rect x="5.5" y="6.5" width="49" height="67" rx="4" fill="none" stroke="${GOLD}" stroke-width="1.6"/>` +
      `<rect x="8.5" y="9.5" width="43" height="61" rx="2.5" fill="none" stroke="${GOLD}" stroke-width=".7"/>` +
      glyph('飛', 30, 40, 46, R) +
      `<path d="M30 11.5l1.4 2.9 3.2.4-2.3 2.2.6 3.2-2.9-1.5-2.9 1.5.6-3.2-2.3-2.2 3.2-.4z" fill="${GOLD}"/>` +
      `<path d="M30 60.5l1.4 2.9 3.2.4-2.3 2.2.6 3.2-2.9-1.5-2.9 1.5.6-3.2-2.3-2.2 3.2-.4z" fill="${GOLD}"/>`
    );
  }
  if (isBonus(kind)) {
    const colour = BONUS_COLOUR[bonusGroup(kind)];
    const idx = kind - 17;
    return (
      `<text x="6" y="17" font-family="Georgia, 'Times New Roman', serif" font-size="15" font-weight="700" fill="${colour}">${bonusNumber(kind)}</text>` +
      glyph(BONUS_GLYPH[idx], 31, 45, 44, colour) +
      `<path d="M40 10q8 0 12 6" fill="none" stroke="${colour}" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>` +
      `<circle cx="52" cy="17.5" r="1.7" fill="${colour}" opacity=".7"/>`
    );
  }
  return '';
}

export function faceSvg(kind: number, hints: boolean): string {
  return `<svg viewBox="0 0 60 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${faceMarkup(kind, hints)}</svg>`;
}

/** A small stand-alone tile for result screens and the rules page. */
export function miniTile(kind: number, hints: boolean, extraClass = ''): string {
  return `<span class="mini-tile ${extraClass}">${faceSvg(kind, hints)}</span>`;
}

export function glyphSvg(ch: string, fill: string): string {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${GLYPHS[ch]}" fill="${fill}"/></svg>`;
}

export const WIND_GLYPHS = WIND_GLYPH;

// ------------------------------------------------------------------ extra faces for Mahjong Solitaire

const NUMERAL_GLYPH = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** One bamboo stick with three knots, centred on (cx, cy). */
function stick(cx: number, cy: number, h: number, colour: string, w = 6): string {
  const top = cy - h / 2;
  const knot = (y: number) => `<rect x="${cx - w / 2 - 1.3}" y="${y - 1.3}" width="${w + 2.6}" height="2.6" rx="1.3" fill="${colour}"/>`;
  return (
    `<rect x="${cx - w / 2}" y="${top}" width="${w}" height="${h}" rx="${w / 2.4}" fill="${colour}"/>` +
    knot(top + 1.3) +
    knot(cy) +
    knot(top + h - 1.3) +
    `<path d="M${cx} ${top + 4.2}V${cy - 2.8}M${cx} ${cy + 2.8}V${top + h - 4.2}" stroke="#fbf6e6" stroke-width="1.1" stroke-linecap="round"/>`
  );
}

/** The 1 of bamboo is drawn as a bird, as on a real set. */
function bambooBird(): string {
  return (
    `<path d="M24 50Q13 58 9 72M25 52Q19 62 18 74M27 53Q26 63 28 73" fill="none" stroke="${G}" stroke-width="3.2" stroke-linecap="round"/>` +
    `<circle cx="9" cy="72" r="2.6" fill="${R}"/><circle cx="18" cy="74" r="2.6" fill="${B}"/><circle cx="28" cy="73" r="2.6" fill="${R}"/>` +
    `<path d="M37 39Q37 28 42 24" fill="none" stroke="${G}" stroke-width="7" stroke-linecap="round"/>` +
    `<ellipse cx="31" cy="43" rx="13" ry="9.5" transform="rotate(-28 31 43)" fill="${G}"/>` +
    `<path d="M22 47Q30 34 43 39Q36 50 22 47Z" fill="${B}"/>` +
    `<path d="M26 45.5Q31 39 39 40.5" fill="none" stroke="#fbf6e6" stroke-width="1.1" stroke-linecap="round"/>` +
    `<circle cx="43" cy="22" r="6.8" fill="${G}"/>` +
    `<circle cx="44.6" cy="21" r="1.9" fill="#fbf6e6"/><circle cx="45" cy="21" r=".9" fill="${INK}"/>` +
    `<path d="M49.3 20.5L57 23.2L49 25.6Z" fill="${R}"/>` +
    `<path d="M40 16.5Q38.5 9 42 6.5M43.5 15.5Q44.5 9.5 49 8.5" fill="none" stroke="${R}" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M31 52V63M27 63H35M37 50V63M33.5 63H41" fill="none" stroke="${R}" stroke-width="1.7" stroke-linecap="round"/>`
  );
}

function bambooFace(n: number): string {
  const rowOf = (xs: number[], y: number, h: number, colour: string, w?: number) => xs.map((x) => stick(x, y, h, colour, w)).join('');
  switch (n) {
    case 1:
      return bambooBird();
    case 2:
      return stick(30, 23, 28, G) + stick(30, 57, 28, B);
    case 3:
      return stick(30, 23, 28, B) + rowOf([17, 43], 57, 28, G);
    case 4:
      return rowOf([18, 42], 23, 28, G) + rowOf([18, 42], 57, 28, B);
    case 5:
      return rowOf([13, 47], 23, 28, G) + stick(30, 40, 28, R) + rowOf([13, 47], 57, 28, B);
    case 6:
      return rowOf([14, 30, 46], 23, 28, G) + rowOf([14, 30, 46], 57, 28, B);
    case 7:
      return stick(30, 15, 20, R) + rowOf([14, 30, 46], 39, 20, G) + rowOf([14, 30, 46], 63, 20, B);
    case 8:
      return rowOf([10.5, 23.5, 36.5, 49.5], 23, 28, G, 5) + rowOf([10.5, 23.5, 36.5, 49.5], 57, 28, B, 5);
    default:
      return [G, R, B].map((c, i) => [15, 40, 65].map((y) => stick(14 + i * 16, y, 21, c)).join('')).join('');
  }
}

function characterFace(n: number): string {
  return glyph(NUMERAL_GLYPH[n - 1], 30, 21, n === 1 ? 26 : 30, INK) + glyph('萬', 30, 55, 38, R);
}

/** The flower tile (plum) or the season tile (spring). All four of each carry this one picture. */
function bonusFace(ch: string, colour: string): string {
  return (
    `<rect x="6.5" y="7.5" width="47" height="65" rx="5" fill="none" stroke="${colour}" stroke-width="1.3" opacity=".55"/>` +
    glyph(ch, 30, 40, 46, colour) +
    [[12, 13], [48, 13], [12, 67], [48, 67]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="${colour}" opacity=".7"/>`).join('')
  );
}

/**
 * Inner SVG for a solitaire tile face. Solitaire faces:
 * 0-8 dots, 9-17 bamboo, 18-26 characters, 27-30 winds, 31-33 dragons, 34 flower, 38 season.
 */
export function solitaireFaceMarkup(face: number, hints: boolean): string {
  if (face < 9) return faceMarkup(face, hints);
  if (face < 18) return bambooFace(face - 8) + (hints ? corner(String(face - 8), 'rgba(27,34,48,.6)') : '');
  if (face < 27) return characterFace(face - 17) + (hints ? corner(String(face - 17), 'rgba(27,34,48,.6)') : '');
  if (face < 31) return faceMarkup(EAST + face - 27, hints);
  if (face < 34) return faceMarkup(RED + face - 31, hints);
  return face >= 38 ? bonusFace('春', B) : bonusFace('梅', R);
}

export function solitaireFaceSvg(face: number, hints: boolean): string {
  return `<svg viewBox="0 0 60 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${solitaireFaceMarkup(face, hints)}</svg>`;
}

export function solitaireMiniTile(face: number, hints: boolean, extraClass = ''): string {
  return `<span class="mini-tile ${extraClass}">${solitaireFaceSvg(face, hints)}</span>`;
}

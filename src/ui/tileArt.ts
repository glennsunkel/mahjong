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

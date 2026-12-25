/** Draws the player's Mahjong room: the room itself, the table and chairs in use, every decoration owned, and the trophies won. */
import type { Career } from './career';
import { TOURNAMENTS } from './config';
import { decorOf, using } from './shop';

const CUP = `<path d="M14 6h20v10a10 10 0 0 1-20 0z" fill="#d9b45a" stroke="#8a6a22" stroke-width="2"/><path d="M14 9H7a7 7 0 0 0 8 9M34 9h7a7 7 0 0 1-8 9" fill="none" stroke="#8a6a22" stroke-width="2.5"/><path d="M21 26h6v8h-6z" fill="#b8912f"/><path d="M14 34h20v6H14z" fill="#5c120d"/>`;

const cup = (x: number, y: number): string => `<g transform="translate(${x} ${y}) scale(0.25)">${CUP}</g>`;

/** What is seen through the window, drawn in a box 90 wide and 74 high. */
const SCENES: Record<string, string> = {
  street: `<rect width="90" height="74" fill="#bfe0f2"/><rect x="4" y="30" width="22" height="44" fill="#a48f7a"/><rect x="30" y="18" width="26" height="56" fill="#8d7b6c"/><rect x="60" y="36" width="28" height="38" fill="#b39c84"/><g fill="#f3ead4"><rect x="9" y="36" width="5" height="6"/><rect x="17" y="36" width="5" height="6"/><rect x="35" y="24" width="6" height="7"/><rect x="45" y="24" width="6" height="7"/><rect x="35" y="38" width="6" height="7"/><rect x="45" y="38" width="6" height="7"/><rect x="66" y="42" width="6" height="6"/><rect x="77" y="42" width="6" height="6"/></g>`,
  garden: `<rect width="90" height="74" fill="#d5efe0"/><circle cx="70" cy="16" r="8" fill="#fff6cf"/><g stroke="#2f8a57" stroke-width="3" fill="none"><path d="M14 74V8M26 74V20M38 74V4"/></g><g fill="#3fa76c"><ellipse cx="20" cy="18" rx="9" ry="3"/><ellipse cx="32" cy="30" rx="9" ry="3"/><ellipse cx="44" cy="14" rx="9" ry="3"/><ellipse cx="8" cy="34" rx="8" ry="3"/></g><ellipse cx="68" cy="70" rx="24" ry="14" fill="#2f8a57"/>`,
  city: `<rect width="90" height="74" fill="#16233f"/><circle cx="72" cy="14" r="7" fill="#f4edc9"/><g fill="#0b1326"><rect x="2" y="30" width="18" height="44"/><rect x="24" y="14" width="16" height="60"/><rect x="44" y="34" width="20" height="40"/><rect x="68" y="26" width="20" height="48"/></g><g fill="#f1c85a"><rect x="6" y="36" width="3" height="3"/><rect x="13" y="44" width="3" height="3"/><rect x="28" y="20" width="3" height="3"/><rect x="34" y="32" width="3" height="3"/><rect x="28" y="46" width="3" height="3"/><rect x="49" y="40" width="3" height="3"/><rect x="57" y="52" width="3" height="3"/><rect x="73" y="32" width="3" height="3"/><rect x="81" y="44" width="3" height="3"/><rect x="73" y="56" width="3" height="3"/></g>`,
  skyline: `<rect width="90" height="40" fill="#f6b37a"/><rect y="26" width="90" height="48" fill="#b86a8f"/><rect y="48" width="90" height="26" fill="#5a3f7d"/><circle cx="45" cy="30" r="10" fill="#ffe6a8"/><g fill="#2a1f45"><rect x="0" y="60" width="10" height="14"/><rect x="12" y="54" width="8" height="20"/><rect x="24" y="62" width="12" height="12"/><rect x="40" y="56" width="7" height="18"/><rect x="52" y="64" width="12" height="10"/><rect x="68" y="52" width="8" height="22"/><rect x="79" y="60" width="11" height="14"/></g>`,
  hills: `<rect width="90" height="74" fill="#dff0f7"/><circle cx="66" cy="18" r="9" fill="#fff0b8"/><ellipse cx="20" cy="70" rx="44" ry="28" fill="#7fb98f"/><ellipse cx="72" cy="74" rx="44" ry="24" fill="#5c9f74"/><ellipse cx="46" cy="80" rx="40" ry="16" fill="#3f8259"/>`,
  hall: `<rect width="90" height="74" fill="#8c1610"/><g fill="none" stroke="#d9b45a" stroke-width="2"><circle cx="45" cy="37" r="22"/><circle cx="45" cy="37" r="15"/><path d="M45 22v30M30 37h30"/></g><g fill="#5c0a07"><path d="M0 0h14c-2 30-6 52-14 74z"/><path d="M90 0H76c2 30 6 52 14 74z"/></g>`,
};

export function roomSvg(career: Career): string {
  const room = using(career, 'room');
  const table = using(career, 'table');
  const tiles = using(career, 'tiles');
  const chairs = using(career, 'chairs').colours ?? ['#8a8f98', '#5b6068'];
  const has = new Set(decorOf(career).map((d) => d.key));
  const won = TOURNAMENTS.filter((t) => career.trophies[t.id]).length;
  const felt = table.felt ?? ['#17593c', '#0c3323'];
  const rim = table.rim ?? '#2a150c';
  const parts: string[] = [];

  // The room: wall, skirting and floorboards.
  parts.push(`<rect width="400" height="166" fill="${room.wall}"/><rect width="400" height="166" fill="url(#room-shade)"/><rect y="154" width="400" height="12" fill="rgba(0,0,0,0.18)"/>`);
  parts.push(`<rect y="166" width="400" height="74" fill="${room.floor}"/>`);
  const boards = Array.from({ length: 11 }, (_, i) => `M${i * 40} 166L${i * 64 - 120} 240`).join('');
  parts.push(`<path d="${boards}" stroke="rgba(0,0,0,0.16)" stroke-width="1.5" fill="none"/>`);

  // The window, or the emblem in the club hall.
  parts.push(`<rect x="149" y="27" width="102" height="86" rx="3" fill="#4a2e1a"/><svg x="155" y="33" width="90" height="74" viewBox="0 0 90 74">${SCENES[room.key ?? 'street'] ?? SCENES.street}</svg>`);
  if (room.key !== 'hall') parts.push(`<path d="M200 33v74M155 70h90" stroke="#4a2e1a" stroke-width="3"/>`);

  // Trophies: in the cabinet when there is one, on a shelf when there is not.
  if (has.has('cabinet')) {
    parts.push(`<rect x="302" y="92" width="74" height="108" rx="3" fill="#4a2e1a"/><rect x="307" y="97" width="64" height="98" fill="#dfeef2" opacity="0.55"/><path d="M307 130h64M307 163h64" stroke="#4a2e1a" stroke-width="3"/>`);
    for (let i = 0; i < won; i++) parts.push(cup(310 + (i % 4) * 15, [117, 150, 183][Math.floor(i / 4)]));
  } else {
    parts.push(`<rect x="28" y="72" width="112" height="5" rx="1" fill="#5c3a22"/><path d="M40 77v10M128 77v10" stroke="#5c3a22" stroke-width="3"/>`);
    for (let i = 0; i < won; i++) parts.push(cup(31 + i * 10.6, 59));
  }

  if (has.has('painting')) parts.push(`<rect x="284" y="28" width="64" height="46" fill="#2a150c"/><rect x="288" y="32" width="56" height="38" fill="#efe7d0"/><path d="M288 70l14-22 9 10 12-24 21 36z" fill="#6b6f78"/><circle cx="334" cy="41" r="4" fill="#c9463a"/>`);
  if (has.has('scroll')) parts.push(`<rect x="361" y="22" width="24" height="5" fill="#8c1610"/><rect x="363" y="27" width="20" height="54" fill="#f6efdc"/><rect x="361" y="81" width="24" height="5" fill="#8c1610"/><path d="M368 38h10M373 34v16M367 56h12M369 50l8 22M377 50l-8 22" stroke="#1b2230" stroke-width="2" fill="none"/>`);
  if (has.has('lantern'))
    for (const x of [130, 268]) parts.push(`<path d="M${x} 0v14" stroke="#2a150c" stroke-width="1.5"/><ellipse cx="${x}" cy="28" rx="11" ry="14" fill="#c9302a"/><path d="M${x - 5} 15h10M${x - 5} 41h10" stroke="#d9b45a" stroke-width="3"/><path d="M${x} 42v10" stroke="#d9b45a" stroke-width="2"/><ellipse cx="${x}" cy="28" rx="20" ry="22" fill="#ffb347" opacity="0.14"/>`);
  if (has.has('screen'))
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 16;
      const y = 96 + (i % 2) * 5;
      parts.push(`<rect x="${x}" y="${y}" width="16" height="100" fill="#2a150c"/><rect x="${x + 2}" y="${y + 3}" width="12" height="94" fill="#7a2a22"/><circle cx="${x + 8}" cy="${y + 30}" r="4" fill="none" stroke="#d9b45a" stroke-width="1.5"/><path d="M${x + 4} ${y + 60}q4-10 8 0" fill="none" stroke="#d9b45a" stroke-width="1.5"/>`);
    }
  if (has.has('aquarium')) parts.push(`<rect x="100" y="150" width="46" height="26" fill="#3a2416"/><rect x="102" y="120" width="42" height="30" fill="#7cc4dd" stroke="#2a150c" stroke-width="2"/><path d="M102 126h42" stroke="#d8f2fa" stroke-width="2"/><g fill="#f08a2c"><ellipse cx="114" cy="136" rx="4" ry="2.4"/><ellipse cx="131" cy="142" rx="4" ry="2.4"/></g><path d="M138 150v-9M134 150v-6" stroke="#2f8a57" stroke-width="2"/>`);
  if (has.has('plant')) parts.push(`<g stroke="#2f8a57" stroke-width="3" fill="none"><path d="M84 184V126M92 184V112M100 184V134"/></g><g fill="#3fa76c"><ellipse cx="78" cy="136" rx="8" ry="3"/><ellipse cx="98" cy="122" rx="8" ry="3"/><ellipse cx="106" cy="144" rx="8" ry="3"/><ellipse cx="86" cy="150" rx="8" ry="3"/></g><path d="M78 182h28l-4 20H82z" fill="#8a4a2a"/>`);
  if (has.has('lamp')) parts.push(`<circle cx="294" cy="104" r="34" fill="#ffd98a" opacity="0.2"/><path d="M294 108v92" stroke="#2a150c" stroke-width="3"/><path d="M284 204h20" stroke="#2a150c" stroke-width="4"/><path d="M286 92h16l6 18h-28z" fill="#f1dc9c" stroke="#8a6a22"/>`);
  if (has.has('rug')) parts.push(`<ellipse cx="200" cy="214" rx="118" ry="21" fill="#8c1610"/><ellipse cx="200" cy="214" rx="104" ry="16" fill="none" stroke="#d9b45a" stroke-width="2" stroke-dasharray="6 4"/>`);

  // Chairs, then the table in front of them.
  const chair = (x: number, flip: number): string =>
    `<g transform="translate(${x} 0) scale(${flip} 1)"><rect x="0" y="146" width="7" height="72" rx="2" fill="${chairs[1]}"/><rect x="0" y="146" width="7" height="34" rx="2" fill="${chairs[0]}"/><rect x="0" y="186" width="30" height="7" rx="2" fill="${chairs[0]}"/><rect x="24" y="192" width="5" height="26" fill="${chairs[1]}"/></g>`;
  parts.push(chair(104, 1), chair(296, -1));
  parts.push(`<rect x="160" y="188" width="9" height="36" fill="${rim}"/><rect x="231" y="188" width="9" height="36" fill="${rim}"/><rect x="160" y="188" width="80" height="36" fill="rgba(0,0,0,0.25)"/>`);
  parts.push(`<ellipse cx="200" cy="189" rx="68" ry="14" fill="${rim}"/><ellipse cx="200" cy="189" rx="68" ry="14" fill="rgba(0,0,0,0.3)"/><ellipse cx="200" cy="184" rx="68" ry="14" fill="${rim}"/><ellipse cx="200" cy="184" rx="60" ry="11" fill="${felt[0]}"/><ellipse cx="200" cy="186" rx="44" ry="7" fill="${felt[1]}" opacity="0.45"/>`);

  // On the table: a few tiles of the set in use, and the table things owned.
  if (has.has('rack')) parts.push(`<rect x="170" y="186" width="60" height="4" rx="1.5" fill="#8a5a32" stroke="#d9b45a" stroke-width="0.8"/>`);
  for (let i = 0; i < 5; i++) parts.push(`<rect x="${178 + i * 9}" y="174" width="8" height="11" rx="1.5" fill="${tiles.back?.[0]}" stroke="${tiles.back?.[1]}" stroke-width="1"/>`);
  if (has.has('dice')) parts.push(`<g fill="#c9302a" stroke="#d9b45a" stroke-width="0.8"><rect x="228" y="179" width="6" height="6" rx="1"/><rect x="236" y="182" width="6" height="6" rx="1"/></g>`);
  if (has.has('lion')) parts.push(`<rect x="326" y="222" width="44" height="10" fill="#3a2416"/><path d="M332 222v-20q0-12 14-12h6q14 0 14 14v18z" fill="#3fa77e"/><circle cx="341" cy="188" r="11" fill="#5fc79a"/><circle cx="337" cy="186" r="1.6" fill="#0c3323"/><circle cx="345" cy="186" r="1.6" fill="#0c3323"/><path d="M336 193q5 4 10 0" fill="none" stroke="#0c3323" stroke-width="1.5"/>`);

  return `<svg viewBox="0 0 400 240" role="img" aria-label="${room.name}"><defs><linearGradient id="room-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.1"/><stop offset="1" stop-color="#000" stop-opacity="0.2"/></linearGradient></defs>${parts.join('')}</svg>`;
}

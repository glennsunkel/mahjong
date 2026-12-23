// Draws the app icon (a Red Dragon tile on felt) and writes the PNG sizes a PWA needs.
import fs from 'node:fs';
import sharp from 'sharp';

const src = fs.readFileSync('src/ui/glyphs.generated.ts', 'utf8');
const glyphs = JSON.parse(src.slice(src.indexOf('= {') + 2, src.lastIndexOf('}') + 1));

/** `inset` shrinks the tile so a maskable icon keeps it inside the safe circle. */
const icon = (inset) => {
  const s = 1 - inset * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="felt" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#2f9665"/><stop offset=".6" stop-color="#17593c"/><stop offset="1" stop-color="#0a2e1f"/></radialGradient>
    <linearGradient id="ivory" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf5"/><stop offset="1" stop-color="#e9ddbc"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#felt)"/>
  <g transform="translate(${256 * (1 - s)} ${256 * (1 - s)}) scale(${s})">
    <g transform="rotate(-6 256 256)">
      <rect x="136" y="110" width="240" height="320" rx="34" fill="#000" opacity=".35" transform="translate(6 22)"/>
      <rect x="136" y="136" width="240" height="320" rx="34" fill="#0f5335"/>
      <rect x="136" y="126" width="240" height="320" rx="34" fill="#1c8053"/>
      <rect x="136" y="104" width="240" height="320" rx="34" fill="#cfc29b"/>
      <rect x="136" y="92" width="240" height="320" rx="34" fill="url(#ivory)"/>
      <path d="${glyphs['中']}" fill="#b4231c" transform="translate(146 142) scale(2.2)"/>
    </g>
  </g>
</svg>`;
};

fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/favicon.svg', icon(0));
const png = (svg, size, file) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/${file}`);
await png(icon(0), 192, 'icon-192.png');
await png(icon(0), 512, 'icon-512.png');
await png(icon(0.12), 512, 'icon-maskable-512.png');
await png(icon(0), 180, 'apple-touch-icon.png');
console.log('Icons written to public/');

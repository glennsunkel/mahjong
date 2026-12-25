/** The shop and the player's Mahjong room. The items are in catalogue.ts and the rules are in shop.ts. */
import { personalityLabel } from '../engine/personalities';
import { closePanel, esc, on, openPanel } from '../ui/panel';
import { miniTile } from '../ui/tileArt';
import { RARITY_LABEL, SHOP_PAGES, SLOT_LABEL, type Item, type Slot } from './catalogue';
import { CAREER } from './config';
import { awardAchievements, buyIn, formatMoney, opponentsOf, venueAccess, type Career } from './career';
import { roomSvg } from './roomArt';
import { buy, canBuy, decorOf, earnedText, homeVenue, itemById, itemsOf, owns, use, using } from './shop';
import type { CareerHost } from './screens';

export interface ShopContext {
  host: CareerHost;
  read(slot: number): Career | null;
  write(slot: number, career: Career): void;
  header(career: Career): string;
  showDashboard(slot: number): void;
  showSlots(): void;
}

/** The slots a career uses one item for, in the order the room screen lists them. */
const USED: Exclude<Slot, 'decor'>[] = ['room', 'table', 'tiles', 'chairs', 'dealer', 'nameplate', 'victory', 'avatar', 'frame', 'title', 'backdrop', 'winSound', 'music', 'ambience'];
const HEARD: Slot[] = ['winSound', 'music', 'ambience'];

/** A small picture of an item for the lists. */
function preview(item: Item): string {
  if (item.slot === 'tiles')
    return `<span class="pv pv-tiles"><i style="background:linear-gradient(155deg, ${item.back![0]}, ${item.back![1]})"></i><i style="background:linear-gradient(155deg, ${item.face![0]}, ${item.face![2]});box-shadow:inset 0 0 0 2px ${item.trim ?? 'transparent'}, 0 2px 0 ${item.edge![1]}${item.glow ? `, 0 0 8px 2px ${item.glow}` : ''}"></i></span>`;
  if (item.slot === 'table') return `<span class="pv pv-table" style="background:radial-gradient(circle, ${item.felt![0]}, ${item.felt![1]});border-color:${item.rim}"></span>`;
  if (item.slot === 'avatar') return `<span class="pv avatar">${miniTile(item.avatar!, false)}</span>`;
  if (item.slot === 'frame') return `<span class="pv avatar frame-${item.key}">${miniTile(13, false)}</span>`;
  if (item.slot === 'room') return `<span class="pv pv-room" style="background:linear-gradient(180deg, ${item.wall} 62%, ${item.floor} 62%)"></span>`;
  if (item.colours) return `<span class="pv pv-swatch" style="background:linear-gradient(180deg, ${item.colours[0]}, ${item.colours[1]});color:${item.ink ?? 'transparent'}">${item.ink ? 'Aa' : ''}</span>`;
  const sign: Partial<Record<Slot, string>> = { winSound: '♪', music: '♫', ambience: '☂', victory: '✦', title: '❝', decor: '❀' };
  return `<span class="pv pv-sign r-${item.rarity}">${sign[item.slot] ?? '·'}</span>`;
}

export function createShopScreens(ctx: ShopContext) {
  const { host, read, write } = ctx;

  /** True when the career is using the item, or, for a decoration, when it is in the room. */
  const inUse = (career: Career, item: Item): boolean => (item.slot === 'decor' ? owns(career, item) : using(career, item.slot).id === item.id);

  function itemRow(career: Career, item: Item, shop: boolean): string {
    const mine = owns(career, item);
    const access = canBuy(career, item);
    let action: string;
    if (inUse(career, item)) action = `<span class="lock">${item.slot === 'decor' ? 'In your room' : 'In use'}</span>`;
    else if (mine) action = `<button class="btn small green" data-use="${item.id}">Use</button>`;
    else if (!shop) action = '';
    else if (access.open) action = `<button class="btn small gold" data-buy="${item.id}">Buy</button>`;
    else action = `<span class="lock">${item.earned ? 'Earned' : 'Locked'}</span>`;
    const price = item.earned ? earnedText(item) : item.price === 0 ? 'Free' : formatMoney(item.price);
    return `<div class="venue item${mine || access.open ? '' : ' locked'}" data-item="${item.id}">
      ${preview(item)}
      <div class="venue-text">
        <b>${esc(item.name)} <small class="r-${item.rarity}">${RARITY_LABEL[item.rarity]}</small></b>
        <span>${esc(item.text)}</span>
        <span>${mine && item.price > 0 ? 'You own this' : price}${!mine && !item.earned && !access.open ? ` · <span class="why">${access.reason}</span>` : ''}</span>
      </div>
      ${HEARD.includes(item.slot) && item.key !== 'off' ? `<button class="btn small plain" data-listen="${item.id}">Listen</button>` : ''}
      ${action}
    </div>`;
  }

  /** Wires the Use and Listen buttons of a list of items. `again` shows the same screen again. */
  function wireItems(panel: HTMLElement, slot: number, career: Career, again: () => void): void {
    on(panel, '[data-use]', (el) => {
      const item = itemById(el.dataset.use!);
      if (item && use(career, item)) write(slot, career);
      again();
    });
    on(panel, '[data-listen]', (el) => {
      const item = itemById(el.dataset.listen!);
      if (item) host.listen(item);
    });
  }

  /** Shows a screen again at the place the player had scrolled to. */
  function keepScroll(panel: HTMLElement, show: () => void): void {
    const top = panel.scrollTop;
    show();
    const next = document.querySelector<HTMLElement>('.overlay .panel');
    if (next) next.scrollTop = top;
  }

  function showShop(slot: number, pageId = SHOP_PAGES[0].id, note = ''): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const page = SHOP_PAGES.find((p) => p.id === pageId) ?? SHOP_PAGES[0];
    const lists = page.slots.map((s) => `${page.slots.length > 1 ? `<h3>${SLOT_LABEL[s]}</h3>` : ''}<div class="venues">${itemsOf(s).map((i) => itemRow(career, i, true)).join('')}</div>`).join('');
    const panel = openPanel(
      `
      <h2>Shop</h2>
      <p class="sub">Your balance is <b class="balance">${formatMoney(career.wallet)}</b>. Everything here changes how your games look and sound. Nothing changes how they play. What you buy is yours for good.</p>
      <div class="tabs">${SHOP_PAGES.map((p) => `<button class="tab${p.id === page.id ? ' on' : ''}" data-page="${p.id}">${p.name}</button>`).join('')}</div>
      ${note}
      ${page.id === 'tables' ? `<p class="sub">Your table is used for games you host at home. Every venue has its own table.</p>` : ''}
      ${page.id === 'room' ? `<p class="sub">A better room brings stronger guests and a higher stake to your home games.</p>` : ''}
      ${lists}
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button><button class="btn" data-act="room">My Mahjong room</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'shop';
    on(panel, '[data-page]', (el) => showShop(slot, el.dataset.page));
    on(panel, '[data-buy]', (el) => confirmBuy(slot, el.dataset.buy!, page.id));
    wireItems(panel, slot, career, () => keepScroll(panel, () => showShop(slot, page.id)));
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
    on(panel, '[data-act="room"]', () => showRoom(slot));
  }

  function confirmBuy(slot: number, id: string, pageId: string): void {
    const career = read(slot);
    const item = itemById(id);
    if (!career || !item || !canBuy(career, item).open) return showShop(slot, pageId);
    const panel = openPanel(`
      <h2>Buy ${esc(item.name)}?</h2>
      <div class="venues">${itemRow(career, item, false)}</div>
      <ul class="lines">
        <li><span>Your balance</span><span>${formatMoney(career.wallet)}</span></li>
        <li><span>Price</span><span class="down">${formatMoney(-item.price)}</span></li>
        <li class="total"><span>Balance after</span><span>${formatMoney(career.wallet - item.price)}</span></li>
      </ul>
      <p class="sub">${item.slot === 'decor' ? 'It goes into your room.' : item.slot === 'room' ? 'You move in at once. Your table, chairs, decorations and trophies come with you.' : 'It is put to use at once. You can change back at any time.'}</p>
      <div class="btn-row">
        <button class="btn plain" data-act="no">Not now</button>
        <button class="btn gold" data-act="yes">Buy for ${formatMoney(item.price)}</button>
      </div>
    `);
    panel.dataset.screen = 'shop-buy';
    on(panel, '[data-listen]', () => host.listen(item));
    on(panel, '[data-act="no"]', () => showShop(slot, pageId));
    on(panel, '[data-act="yes"]', () => {
      const now = Date.now();
      if (!buy(career, item, now)) return showShop(slot, pageId);
      const fresh = awardAchievements(career, now);
      write(slot, career);
      host.coins();
      const note = `<p class="notice good">You bought <b>${esc(item.name)}</b>.</p>${fresh.map((a) => `<p class="notice good">Achievement: <b>${esc(a.name)}</b>. ${esc(a.text)}</p>`).join('')}`;
      showShop(slot, pageId, note);
    });
  }

  /** The player's room: a picture of it, the home game, and everything in use. */
  function showRoom(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const room = using(career, 'room');
    const home = homeVenue(career);
    const access = venueAccess(career, home);
    const busy = !!career.active || !!career.tournament;
    const rooms = itemsOf('room');
    const next = rooms[rooms.findIndex((r) => r.id === room.id) + 1];
    const decor = decorOf(career);
    const trophies = Object.keys(career.trophies).length;
    const rows = USED.map((s) => {
      const item = using(career, s);
      const choice = itemsOf(s).filter((i) => owns(career, i)).length;
      return `<li><span>${SLOT_LABEL[s]}</span><span>${esc(item.name)}</span><span>${choice > 1 ? `<button class="btn small plain" data-change="${s}">Change</button>` : ''}</span></li>`;
    }).join('');
    const panel = openPanel(
      `
      ${ctx.header(career)}
      <h2>My Mahjong room</h2>
      <p class="sub">${esc(room.name)}. ${esc(room.text)}</p>
      <div class="room-scene">${roomSvg(career)}</div>
      <p class="sub">${trophies === 0 ? 'Trophies you win are shown here.' : `${trophies} ${trophies === 1 ? 'trophy' : 'trophies'} on show.`} ${decor.length ? `Decorations: ${decor.map((d) => esc(d.name)).join(', ')}.` : 'No decorations yet.'}</p>
      <div class="venue">
        <div class="venue-text">
          <b>Host a game here <small>${home.difficulty}</small></b>
          <span>One East round on your own table. ${home.stake}x stake · ${formatMoney(home.stake * CAREER.pointValue)} a point · you need ${formatMoney(buyIn(home))}.</span>
          <span>Your guests: ${opponentsOf(home).map((o) => `${esc(o.name)} (${personalityLabel(o)})`).join(', ')}</span>
          ${busy ? `<span class="why">Finish the game or the tournament you are in first.</span>` : access.open ? '' : `<span class="why">${access.reason}</span>`}
        </div>
        ${!busy && access.open ? `<button class="btn small green" data-act="host">Host a game</button>` : `<span class="lock">Not now</span>`}
      </div>
      ${next ? `<p class="sub">Next room: <b>${esc(next.name)}</b>, ${formatMoney(next.price)}. It brings ${next.stake}x home games.</p>` : `<p class="sub">This is the finest room there is.</p>`}
      <h3>In use</h3>
      <ul class="lines three using">${rows}</ul>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button><button class="btn gold" data-act="shop">Shop</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'room';
    on(panel, '[data-change]', (el) => showChange(slot, el.dataset.change as Exclude<Slot, 'decor'>));
    on(panel, '[data-act="host"]', () => {
      closePanel();
      host.play(slot, career, home, false);
    });
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
    on(panel, '[data-act="shop"]', () => showShop(slot, 'room'));
  }

  /** Everything the career owns for one slot, to choose from. */
  function showChange(slot: number, itemSlot: Exclude<Slot, 'decor'>): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const mine = itemsOf(itemSlot).filter((i) => owns(career, i));
    const page = SHOP_PAGES.find((p) => p.slots.includes(itemSlot))!;
    const panel = openPanel(
      `
      <h2>${SLOT_LABEL[itemSlot]}</h2>
      <p class="sub">These are the ones you own. The shop has ${itemsOf(itemSlot).length - mine.length} more.</p>
      <div class="venues">${mine.map((i) => itemRow(career, i, false)).join('')}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button><button class="btn gold" data-act="shop">See the shop</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'room-change';
    wireItems(panel, slot, career, () => keepScroll(panel, () => showChange(slot, itemSlot)));
    on(panel, '[data-act="back"]', () => showRoom(slot));
    on(panel, '[data-act="shop"]', () => showShop(slot, page.id));
  }

  return { showShop, showRoom };
}

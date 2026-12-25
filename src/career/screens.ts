/** Career mode screens. The rules are in career.ts and every number is in config.ts. */
import { SKILL_LABEL } from '../engine/bot';
import type { SaveStore } from '../save/store';
import { closePanel, esc, on, openPanel } from '../ui/panel';
import { miniTile } from '../ui/tileArt';
import { AVATARS, CAREER, LATER, RANKS, STARTER_TABLES, STARTER_TILES, VENUES, type Venue } from './config';
import { RECOVERY_VENUE, buyIn, careerKey, formatMoney, isCareer, needsRecovery, newCareer, nextRank, pointMoney, rankOf, venueAccess, venueById, type Career, type Settlement } from './career';

export interface CareerHost {
  store: SaveStore;
  /** Sits the player down at a venue, or back down at the game they left. */
  play(slot: number, career: Career, venue: Venue, resume: boolean): void;
  /** Ends the game the player left, at the scores as they stand, and returns the result. */
  settle(slot: number, career: Career): Settlement | null;
  /** Back to the Three-Player Mahjong menu. */
  back(): void;
  coins(): void;
}

const place = (n: number): string => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
const percent = (part: number, whole: number): string => (whole === 0 ? '—' : `${Math.round((part / whole) * 100)}%`);
const date = (at: number): string => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const signedClass = (n: number): string => (n > 0 ? 'up' : n < 0 ? 'down' : '');

export function createCareerScreens(host: CareerHost) {
  const read = (slot: number): Career | null => {
    const c = host.store.peek(careerKey(slot));
    return isCareer(c) ? c : null;
  };
  const write = (slot: number, career: Career): void => host.store.set(careerKey(slot), career);

  function header(career: Career): string {
    const rank = rankOf(career.reputation);
    const next = nextRank(career.reputation);
    const span = next ? next.reputation - rank.reputation : 1;
    const done = next ? Math.min(1, (career.reputation - rank.reputation) / span) : 1;
    return `
      <div class="career-head">
        <div class="avatar">${miniTile(career.avatar, false)}</div>
        <div class="career-who">
          <b>${esc(career.name)}</b>
          <span>${rank.name} · rank ${rank.level} of ${RANKS.length}</span>
        </div>
        <div class="career-money"><small>Balance</small>${formatMoney(career.wallet)}</div>
      </div>
      <div class="rep">
        <div class="rep-bar"><i style="width:${(done * 100).toFixed(1)}%"></i></div>
        <div class="rep-text"><span>${career.reputation.toLocaleString()} reputation</span><span>${next ? `${(next.reputation - career.reputation).toLocaleString()} more for ${next.name}` : 'The highest rank'}</span></div>
      </div>`;
  }

  /** The list of careers. A player can keep several. */
  function showSlots(): void {
    const rows = Array.from({ length: CAREER.slots }, (_, i) => {
      const slot = i + 1;
      const c = read(slot);
      if (!c)
        return `<div class="slot empty"><div class="slot-text"><b>Career ${slot}</b><span>Empty</span></div><button class="btn small" data-new="${slot}">Start a career</button></div>`;
      return `<div class="slot">
        <div class="avatar">${miniTile(c.avatar, false)}</div>
        <div class="slot-text"><b>${esc(c.name)}</b><span>${rankOf(c.reputation).name} · ${formatMoney(c.wallet)} · ${c.stats.games} ${c.stats.games === 1 ? 'game' : 'games'}</span></div>
        <button class="btn small green" data-open="${slot}">Continue</button>
        <button class="btn small plain" data-delete="${slot}" aria-label="Delete career ${slot}">Delete</button>
      </div>`;
    }).join('');
    const panel = openPanel(`
      <h2>Career mode</h2>
      <p class="sub">Start as an unknown player with ${formatMoney(CAREER.startingMoney)} and play your way up. All money is play money.</p>
      <div class="slots">${rows}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `);
    panel.dataset.screen = 'career-slots';
    on(panel, '[data-new]', (el) => showNewCareer(Number(el.dataset.new)));
    on(panel, '[data-open]', (el) => showDashboard(Number(el.dataset.open)));
    on(panel, '[data-delete]', (el) => confirmDelete(Number(el.dataset.delete)));
    on(panel, '[data-act="back"]', () => host.back());
  }

  function confirmDelete(slot: number): void {
    const c = read(slot);
    if (!c) return showSlots();
    const panel = openPanel(`
      <h2>Delete this career?</h2>
      <p>${esc(c.name)}, ${rankOf(c.reputation).name}, ${formatMoney(c.wallet)}.</p>
      <p class="sub">The career is removed from your account on every device. This cannot be undone.</p>
      <div class="btn-row">
        <button class="btn plain" data-act="keep">Keep it</button>
        <button class="btn" data-act="delete">Delete</button>
      </div>
    `);
    on(panel, '[data-act="keep"]', () => showSlots());
    on(panel, '[data-act="delete"]', () => {
      host.store.remove(careerKey(slot));
      showSlots();
    });
  }

  function showNewCareer(slot: number): void {
    const picks = { avatar: AVATARS[0], tiles: STARTER_TILES[0].id, table: STARTER_TABLES[0].id };
    const panel = openPanel(
      `
      <h2>New career</h2>
      <div class="field stack"><label for="career-name">Your player name</label><input id="career-name" class="text-input" maxlength="16" autocomplete="off" placeholder="Name" /></div>
      <div class="field stack"><label>Your avatar</label>
        <div class="pick-row">${AVATARS.map((k, i) => `<button class="pick avatar${i === 0 ? ' on' : ''}" data-pick="avatar" data-value="${k}">${miniTile(k, false)}</button>`).join('')}</div>
      </div>
      <div class="field stack"><label>Your tile set</label>
        <div class="pick-row">${STARTER_TILES.map((t, i) => `<button class="pick swatch${i === 0 ? ' on' : ''}" data-pick="tiles" data-value="${t.id}"><i style="background:linear-gradient(155deg, ${t.back[0]}, ${t.back[1]})"></i>${t.name}</button>`).join('')}</div>
      </div>
      <div class="field stack"><label>Your table<small>Used for games at home. Every venue has its own table.</small></label>
        <div class="pick-row">${STARTER_TABLES.map((t, i) => `<button class="pick swatch${i === 0 ? ' on' : ''}" data-pick="table" data-value="${t.id}"><i style="background:radial-gradient(circle, ${t.felt[0]}, ${t.felt[1]})"></i>${t.name}</button>`).join('')}</div>
      </div>
      <p class="sub">You start with ${formatMoney(CAREER.startingMoney)}, no reputation, and a seat at the neighbourhood venues.</p>
      <div class="btn-row">
        <button class="btn plain" data-act="back">Back</button>
        <button class="btn" data-act="create">Start career</button>
      </div>
    `,
      true,
    );
    const name = panel.querySelector<HTMLInputElement>('#career-name')!;
    on(panel, '[data-pick]', (el) => {
      const group = el.dataset.pick as keyof typeof picks;
      panel.querySelectorAll(`[data-pick="${group}"]`).forEach((b) => b.classList.toggle('on', b === el));
      if (group === 'avatar') picks.avatar = Number(el.dataset.value);
      else picks[group] = el.dataset.value!;
    });
    on(panel, '[data-act="back"]', () => showSlots());
    on(panel, '[data-act="create"]', () => {
      if (!name.value.trim()) {
        name.focus();
        name.classList.add('missing');
        return;
      }
      write(slot, newCareer(name.value, picks.avatar, picks.tiles, picks.table, Date.now()));
      showDashboard(slot);
    });
  }

  /** The main career screen. */
  function showDashboard(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    const active = career.active && venueById(career.active.venueId);
    const recent = career.recent
      .slice(0, 5)
      .map((g) => `<li><span>${date(g.at)} · ${esc(g.venueName)}</span><span>${place(g.place)}</span><span class="${signedClass(g.money)}">${formatMoney(g.money, true)}</span></li>`)
      .join('');
    const panel = openPanel(
      `
      ${header(career)}
      ${
        active
          ? `<div class="notice"><span>You left a game at ${esc(active.name)}. You are ${formatMoney(career.active!.match.scores[0] * pointMoney(active), true)} at hand ${career.active!.match.handNumber}.</span>
             <div class="btn-row"><button class="btn green" data-act="resume">Go back to the table</button><button class="btn plain" data-act="settle">Settle now</button></div></div>`
          : ''
      }
      <div class="btn-col">
        ${active ? '' : `<button class="btn green" data-act="play">Play a casual game</button>`}
        <button class="btn plain" data-act="stats">Career statistics</button>
        <button class="btn plain" data-act="ledger">Money in and out</button>
      </div>
      ${recent ? `<h3>Recent results</h3><ul class="lines three">${recent}</ul>` : ''}
      <h3>Not built yet</h3>
      <p class="sub">${LATER.join(' · ')}. These come in later versions of career mode.</p>
      <div class="btn-row"><button class="btn plain" data-act="back">All careers</button></div>
    `,
      true,
    );
    on(panel, '[data-act]', (el) => {
      switch (el.dataset.act) {
        case 'play':
          return showVenues(slot);
        case 'resume':
          closePanel();
          return host.play(slot, career, active!, true);
        case 'settle': {
          const result = host.settle(slot, career);
          return result ? showSettlement(slot, result) : showDashboard(slot);
        }
        case 'stats':
          return showStats(slot);
        case 'ledger':
          return showLedger(slot);
        case 'back':
          return showSlots();
      }
    });
  }

  function venueRow(career: Career, venue: Venue, free = false): string {
    const access = free ? ({ open: true } as const) : venueAccess(career, venue);
    const record = career.stats.venues[venue.id];
    const terms = free
      ? `No stake · paid ${formatMoney(CAREER.recovery.playReward)} for playing, ${formatMoney(CAREER.recovery.playReward + CAREER.recovery.winReward)} for winning`
      : `${venue.stake}x stake · ${formatMoney(venue.stake * CAREER.pointValue)} a point · bring ${formatMoney(buyIn(venue))}`;
    return `<div class="venue${access.open ? '' : ' locked'}">
      <div class="venue-text">
        <b>${esc(venue.name)} <small>${venue.difficulty}</small></b>
        <span>${esc(venue.blurb)}</span>
        <span>${terms}</span>
        <span>At the table: ${venue.opponents.map((o) => `${esc(o.name)} (${SKILL_LABEL[o.skill]})`).join(', ')}</span>
        ${record ? `<span>Your record here: ${record.wins} won of ${record.games} · ${formatMoney(record.net, true)}</span>` : ''}
        ${access.open ? '' : `<span class="why">${access.reason}</span>`}
      </div>
      ${access.open ? `<button class="btn small green" data-venue="${venue.id}">Sit down</button>` : `<span class="lock">Locked</span>`}
    </div>`;
  }

  function showVenues(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    const recovery = needsRecovery(career);
    const panel = openPanel(
      `
      <h2>Play a casual game</h2>
      <p class="sub">One East round against two regulars. Your balance is ${formatMoney(career.wallet)}. You can never lose more than you have.</p>
      ${recovery ? `<p class="notice">You cannot afford a seat at any venue. Play free community games until you can. Your rank, reputation and records are kept.</p>${venueRow(career, RECOVERY_VENUE, true)}` : ''}
      <div class="venues">${VENUES.map((v) => venueRow(career, v)).join('')}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    on(panel, '[data-venue]', (el) => {
      const venue = venueById(el.dataset.venue!);
      if (!venue) return;
      closePanel();
      host.play(slot, career, venue, false);
    });
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  /** Shown when a career game ends. */
  function showSettlement(slot: number, s: Settlement): void {
    const career = read(slot);
    if (!career) return showSlots();
    const promoted = s.rankAfter.level > s.rankBefore.level;
    const free = s.venueId === RECOVERY_VENUE.id;
    const panel = openPanel(`
      <div class="logo"><h1>${s.place === 1 ? 'You won the game' : `You finished ${place(s.place)}`}</h1><p class="sub">${esc(s.venueName)}</p></div>
      <ul class="lines">
        <li><span>${free ? 'Paid for playing' : s.money >= 0 ? 'Winnings' : 'Losses'}</span><span class="${signedClass(s.money)}">${formatMoney(s.money, true)}</span></li>
        ${s.forgiven > 0 ? `<li><span>The table let you off</span><span>${formatMoney(s.forgiven)}</span></li>` : ''}
        <li><span>Reputation</span><span class="${signedClass(s.reputation)}">+${s.reputation.toLocaleString()}</span></li>
        <li class="total"><span>Balance</span><span>${formatMoney(career.wallet)}</span></li>
      </ul>
      ${promoted ? `<p class="notice good">New rank: <b>${s.rankAfter.name}</b>.${s.opened.length ? ` ${s.opened.map((v) => esc(v.name)).join(' and ')} will now let you in.` : ''}</p>` : ''}
      ${needsRecovery(career) ? `<p class="notice">You cannot afford a seat at any venue now. Free community games will get you back on your feet.</p>` : ''}
      <div class="btn-row">
        <button class="btn plain" data-act="home">Career</button>
        <button class="btn" data-act="again">Play again</button>
      </div>
    `);
    if (s.money > 0) host.coins();
    on(panel, '[data-act="home"]', () => showDashboard(slot));
    on(panel, '[data-act="again"]', () => showVenues(slot));
  }

  function showStats(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    const st = career.stats;
    const line = (label: string, value: string) => `<li><span>${label}</span><span>${value}</span></li>`;
    const venues = [...VENUES, RECOVERY_VENUE]
      .filter((v) => st.venues[v.id])
      .map((v) => `<li><span>${esc(v.name)}</span><span>${st.venues[v.id].wins} of ${st.venues[v.id].games}</span><span class="${signedClass(st.venues[v.id].net)}">${formatMoney(st.venues[v.id].net, true)}</span></li>`)
      .join('');
    const panel = openPanel(
      `
      <h2>Career statistics</h2>
      <h3>Play</h3>
      <ul class="lines">
        ${line('Games played', String(st.games))}
        ${line('Games won', `${st.gamesWon} (${percent(st.gamesWon, st.games)})`)}
        ${line('Games won in a row now', String(st.streak))}
        ${line('Longest run of games won', String(st.longestStreak))}
        ${line('Hands played', String(st.hands))}
        ${line('Hands won', `${st.handsWon} (${percent(st.handsWon, st.hands)})`)}
        ${line('Won by drawing the tile yourself', String(st.selfDrawWins))}
        ${line('Won on a discard', String(st.discardWins))}
        ${line('Times your discard gave another player the win', String(st.dealtIn))}
        ${line('Biggest winning hand', st.biggestHandTai ? `${st.biggestHandTai} tai` : '—')}
        ${line('Most valuable hand', st.mostValuableHand ? formatMoney(st.mostValuableHand) : '—')}
      </ul>
      <h3>Money</h3>
      <ul class="lines">
        ${line('Balance', formatMoney(career.wallet))}
        ${line('Won in total', formatMoney(st.earned))}
        ${line('Lost in total', formatMoney(st.lost))}
        ${line('Profit since the start', formatMoney(st.earned - st.lost, true))}
        ${line('Highest balance', formatMoney(st.highestBalance))}
      </ul>
      ${venues ? `<h3>By venue</h3><ul class="lines three"><li class="head"><span>Venue</span><span>Won</span><span>Money</span></li>${venues}</ul>` : ''}
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  function showLedger(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    const rows = career.ledger
      .map((e) => `<li><span>${date(e.at)} · ${esc(e.label)}</span><span class="${signedClass(e.amount)}">${formatMoney(e.amount, true)}</span><span>${formatMoney(e.balance)}</span></li>`)
      .join('');
    const panel = openPanel(
      `
      <h2>Money in and out</h2>
      <p class="sub">The newest entry is first. The last ${CAREER.ledgerLimit} entries are kept.</p>
      <ul class="lines three scroll"><li class="head"><span>What</span><span>Amount</span><span>Balance</span></li>${rows}</ul>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  return { showSlots, showDashboard, showSettlement };
}

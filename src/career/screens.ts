/** Career mode screens. The rules are in career.ts and every number is in config.ts. */
import { personalityLabel } from '../engine/personalities';
import type { SaveStore } from '../save/store';
import { closePanel, esc, on, openPanel } from '../ui/panel';
import { miniTile } from '../ui/tileArt';
import { ACHIEVEMENTS, AVATARS, CAREER, RANKS, STARTER_TABLES, STARTER_TILES, TOURNAMENTS, VENUES, type AchievementDef, type TournamentDef, type Venue } from './config';
import { RECOVERY_VENUE, YOU, buyIn, careerKey, formatMoney, isCareer, needsRecovery, newCareer, nextRank, opponentsOf, pointMoney, rankOf, upgradeCareer, venueAccess, venueById, worldRank, worldRanking, type Career, type Settlement } from './career';
import { ROSTER, rosterPlayer } from './roster';
import type { Item } from './catalogue';
import { homeVenue, using } from './shop';
import { createShopScreens } from './shopScreens';
import { createDepthScreens, newsHtml } from './depthScreens';
import { createEndgameScreens } from './endgameScreens';
import { defending } from './endgame';
import { cityVenue, cityVenueId } from './depth';
import { DESTINATIONS } from './world';
import { playsAs, prizeFor, roundsText, stageName, tableOpponents, tournamentAccess, tournamentById, type StageOutcome, type TableResult, type TournamentOutcome } from './tournament';

export interface CareerHost {
  store: SaveStore;
  /** Sits the player down at a venue, or back down at the game they left. */
  play(slot: number, career: Career, venue: Venue, resume: boolean): void;
  /** Ends the game the player left, at the scores as they stand, and returns the result. */
  settle(slot: number, career: Career): Settlement | null;
  /** Sits the player down at their tournament table, or back down at it. */
  playTable(slot: number, career: Career, resume: boolean): void;
  /** Gives up the tournament the player is in. The result is shown when the other tables have finished. */
  withdraw(slot: number, career: Career): void;
  /** Draws the tables of a tournament and takes the entry fee. */
  enter(slot: number, career: Career, def: TournamentDef): void;
  /** Back to the Three-Player Mahjong menu. */
  back(): void;
  coins(): void;
  /** Plays a sound item, so the player can hear it before buying or using it. */
  listen(item: Item): void;
}

const place = (n: number): string => (n === 0 ? 'Out' : (['1st', '2nd', '3rd'][n - 1] ?? `${n}th`));
const points = (n: number): string => `${n > 0 ? '+' : n < 0 ? '\u2212' : ''}${Math.abs(n).toLocaleString()}`;
const percent = (part: number, whole: number): string => (whole === 0 ? '—' : `${Math.round((part / whole) * 100)}%`);
const date = (at: number): string => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const signedClass = (n: number): string => (n > 0 ? 'up' : n < 0 ? 'down' : '');

export function createCareerScreens(host: CareerHost) {
  const read = (slot: number): Career | null => {
    const c = host.store.peek(careerKey(slot));
    return isCareer(c) ? upgradeCareer(c) : null;
  };
  const write = (slot: number, career: Career): void => host.store.set(careerKey(slot), career);

  function header(career: Career): string {
    const rank = rankOf(career.reputation);
    const next = nextRank(career.reputation);
    const span = next ? next.reputation - rank.reputation : 1;
    const done = next ? Math.min(1, (career.reputation - rank.reputation) / span) : 1;
    const backdrop = using(career, 'backdrop');
    const paint = backdrop.colours ? ` backed" style="background:linear-gradient(160deg, ${backdrop.colours[0]}, ${backdrop.colours[1]});--head-ink:${backdrop.ink}` : '';
    return `
      <div class="career-head${paint}">
        <div class="avatar frame-${using(career, 'frame').key}">${miniTile(career.avatar, false)}</div>
        <div class="career-who">
          <b>${esc(career.name)} <small class="title">${esc(using(career, 'title').name)}</small></b>
          <span>${rank.name} · rank ${rank.level} of ${RANKS.length} · world number ${worldRank(career)}</span>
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
        <div class="avatar frame-${using(c, 'frame').key}">${miniTile(c.avatar, false)}</div>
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
    if (career.review) return depth.showReview(slot);
    const active = career.active && venueById(career.active.venueId, career);
    const news = newsHtml(career);
    if (news) write(slot, career);
    const event = career.tournament && tournamentById(career.tournament.id);
    const recent = career.recent
      .slice(0, 5)
      .map((g) => `<li><span>${date(g.at)} · ${esc(g.venueName)}</span><span>${place(g.place)}</span><span class="${signedClass(g.money)}">${formatMoney(g.money, true)}</span></li>`)
      .join('');
    const panel = openPanel(
      `
      ${header(career)}
      <p class="season-line" data-season>${depth.seasonLine(career)}</p>
      ${endgame.clubLine(career) ? `<p class="sub" data-club-line>${endgame.clubLine(career)}</p>` : ''}
      ${news}
      ${
        active
          ? `<div class="notice"><span>You left a game at ${esc(active.name)}. You are ${formatMoney(career.active!.match.scores[0] * pointMoney(active), true)} at hand ${career.active!.match.handNumber}.</span>
             <div class="btn-row"><button class="btn green" data-act="resume">Go back to the table</button><button class="btn plain" data-act="settle">Settle now</button></div></div>`
          : ''
      }
      ${event ? `<div class="notice"><span>You are in the ${esc(event.name)}: ${stageName(event, career.tournament!.stage)}.</span><div class="btn-row"><button class="btn green" data-act="hub">Go to the tournament</button></div></div>` : ''}
      <div class="btn-col">
        ${active || event ? '' : `<button class="btn green" data-act="play">Play a casual game</button>`}
        ${event ? '' : `<button class="btn gold" data-act="tournaments">Tournaments</button>`}
      </div>
      <div class="btn-grid">
        <button class="btn plain" data-act="calendar">Season calendar</button>
        <button class="btn plain" data-act="map">World map</button>
        <button class="btn plain" data-act="challenges">Challenges</button>
        <button class="btn plain" data-act="rivals">Rivals</button>
        <button class="btn plain" data-act="sponsors">Sponsors</button>
        <button class="btn plain" data-act="rankings">World ranking</button>
        <button class="btn plain" data-act="room">My Mahjong room</button>
        <button class="btn plain" data-act="shop">Shop</button>
        <button class="btn plain" data-act="club">My club</button>
        <button class="btn plain" data-act="legends">Legends</button>
        <button class="btn plain" data-act="hall">Hall of Fame</button>
        <button class="btn plain" data-act="cabinet">Trophies and achievements</button>
        <button class="btn plain" data-act="stats">Career statistics</button>
        <button class="btn plain" data-act="ledger">Money in and out</button>
      </div>
      ${recent ? `<h3>Recent results</h3><ul class="lines three">${recent}</ul>` : ''}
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
        case 'hub':
          return showHub(slot);
        case 'tournaments':
          return showTournaments(slot);
        case 'calendar':
          return depth.showCalendar(slot);
        case 'map':
          return depth.showMap(slot);
        case 'challenges':
          return depth.showChallenges(slot);
        case 'rivals':
          return depth.showRivals(slot);
        case 'sponsors':
          return depth.showSponsors(slot);
        case 'club':
          return endgame.showClub(slot);
        case 'legends':
          return endgame.showLegends(slot);
        case 'hall':
          return endgame.showHall(slot);
        case 'room':
          return shop.showRoom(slot);
        case 'shop':
          return shop.showShop(slot);
        case 'rankings':
          return showRankings(slot);
        case 'cabinet':
          return showCabinet(slot);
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
        <span>At the table: ${opponentsOf(venue).map((o) => `${esc(o.name)} (${personalityLabel(o)})`).join(', ')}</span>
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
      <div class="venues">${venueRow(career, homeVenue(career))}${VENUES.map((v) => venueRow(career, v)).join('')}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    on(panel, '[data-venue]', (el) => {
      const venue = venueById(el.dataset.venue!, career);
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
    const news = newsHtml(career);
    if (news) write(slot, career);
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
      ${earned(s.achievements)}
      ${news}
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
    const venues = [{ ...homeVenue(career), name: 'Home games' }, ...VENUES, RECOVERY_VENUE, ...DESTINATIONS.map((d) => ({ id: cityVenueId(d.code), name: cityVenue(d, ['', '']).name }))]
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
        ${line('Spent in the shop and on the club', formatMoney(st.spent))}
        ${line('Profit at the table since the start', formatMoney(st.earned - st.lost, true))}
        ${line('Highest balance', formatMoney(st.highestBalance))}
      </ul>
      <h3>Tournaments</h3>
      <ul class="lines">
        ${line('Entered', String(st.tournamentsEntered))}
        ${line('Won', String(st.tournamentsWon))}
        ${line('Final tables reached (27 players or more)', String(st.finals))}
        ${line('Prize money', formatMoney(st.prizeMoney))}
        ${line('World ranking', `Number ${worldRank(career)} (best: ${career.rankBest})`)}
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

  // ------------------------------------------------------------------ tournaments

  const earned = (list: AchievementDef[]): string => list.map((a) => `<p class="notice good">Achievement: <b>${esc(a.name)}</b>. ${esc(a.text)}</p>`).join('');
  const nameOf = (career: Career, id: string): string => (id === YOU ? esc(career.name) : esc(rosterPlayer(id)?.name ?? '?'));

  /** How the player has done against a computer player so far. */
  function versus(career: Career, id: string): string {
    const r = career.people[id];
    return r && r.games > 0 ? `You finished ahead ${r.ahead} of ${r.games}` : 'Not met yet';
  }

  function showTournaments(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    if (career.tournament) return showHub(slot);
    const rows = TOURNAMENTS.map((def) => {
      const access = tournamentAccess(career, def);
      const trophy = career.trophies[def.id];
      const stages = def.stageRounds.map((r, i) => `${stageName(def, i)}: ${roundsText(r)}`).join(' · ');
      return `<div class="venue${access.open ? '' : ' locked'}">
        <div class="venue-text">
          <b>${esc(def.name)} <small>${def.players} players${def.major ? ' · major' : ''}</small></b>
          <span>${esc(def.blurb)}</span>
          <span>${defending(career, def) ? 'No entry fee for the defending champion' : `Entry ${formatMoney(def.entryFee)}`} · prizes ${formatMoney(prizeFor(def, 1))}, ${formatMoney(prizeFor(def, 2))}, ${formatMoney(prizeFor(def, 3))}</span>
          <span>${stages}</span>
          ${def.sharpen > 0 ? `<span>Every player plays ${def.sharpen === 1 ? 'one level' : 'two levels'} above their usual game here.</span>` : ''}
          ${trophy ? `<span class="won">Won ${trophy.wins === 1 ? 'once' : `${trophy.wins} times`}</span>` : ''}
          ${career.held[def.id] ? `<span class="won" data-held>${defending(career, def) ? 'You hold this title. Win it this season to defend it.' : `You hold this title${career.held[def.id].defences ? ` and have defended it ${career.held[def.id].defences === 1 ? 'once' : `${career.held[def.id].defences} times`}` : ''}.`}</span>` : ''}
          ${access.open ? '' : `<span class="why">${access.reason}</span>`}
        </div>
        ${access.open ? `<button class="btn small green" data-enter="${def.id}">Enter</button>` : `<span class="lock">${trophy ? 'Won' : 'Locked'}</span>`}
      </div>`;
    }).join('');
    const panel = openPanel(
      `
      <h2>Tournaments</h2>
      <p class="sub">This is the ladder: ten tournaments that can be entered on any day. City events and invitationals are in the season calendar. Tables of three. The highest score at each table goes through. Win a tournament to be invited to the next one. Your balance is ${formatMoney(career.wallet)}; only the entry fee and the prize touch it.</p>
      <div class="venues">${rows}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button><button class="btn plain" data-act="calendar">Season calendar</button></div>
    `,
      true,
    );
    on(panel, '[data-act="calendar"]', () => depth.showCalendar(slot));
    on(panel, '[data-enter]', (el) => {
      const def = tournamentById(el.dataset.enter!);
      if (!def) return;
      host.enter(slot, career, def);
      showHub(slot);
    });
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  function tableLine(career: Career, r: TableResult): string {
    return `<li>${r.ids.map((id, i) => `<span class="${id === r.winner ? 'through' : ''}${id === YOU ? ' me' : ''}">${nameOf(career, id)} <small>${points(r.scores[i])}</small></span>`).join('')}</li>`;
  }

  /** The tournament the player is in: their table, the other tables, and the stages played. */
  function showHub(slot: number): void {
    const career = read(slot);
    const t = career?.tournament;
    const def = t && tournamentById(t.id);
    if (!career || !t || !def) return career ? showDashboard(slot) : showSlots();
    const rivals = tableOpponents(career);
    const playing = t.match !== null && !t.match.finished;
    const others = t.tables.slice(1);
    const panel = openPanel(
      `
      <h2>${esc(def.name)}</h2>
      <p class="sub">${stageName(def, t.stage)} · ${t.tables.length * 3} players left · this table plays ${roundsText(def.stageRounds[t.stage])}. ${t.stage === def.stageRounds.length - 1 ? `The winner takes ${formatMoney(prizeFor(def, 1))}.` : 'The highest score goes through.'}</p>
      <h3>Your table</h3>
      <div class="venues">${rivals
        .map((o) => {
          const as = playsAs(def, o);
          return `<div class="venue"><div class="avatar">${miniTile(o.avatar, false)}</div><div class="venue-text"><b>${esc(o.name)} <small>${esc(o.home)}</small></b><span>${personalityLabel(as)}${as.skill !== o.skill ? ` (usually ${personalityLabel(o)})` : ''}</span><span>${versus(career, o.id)}</span></div></div>`;
        })
        .join('')}</div>
      ${playing ? `<p class="notice">Your table is at hand ${t.match!.handNumber}. You are ${points(t.match!.scores[0])}.</p>` : ''}
      <div class="btn-row">
        <button class="btn plain" data-act="withdraw">Withdraw</button>
        <button class="btn green" data-act="play">${playing ? 'Go back to the table' : 'Sit down'}</button>
      </div>
      ${others.length ? `<h3>Other tables</h3><ul class="tables">${others.map((ids) => `<li>${ids.map((id) => `<span>${nameOf(career, id)}</span>`).join('')}</li>`).join('')}</ul>` : ''}
      ${t.history.map((stage, i) => `<h3>${stageName(def, i)} results</h3><ul class="tables">${stage.map((r) => tableLine(career, r)).join('')}</ul>`).reverse().join('')}
      <div class="btn-row"><button class="btn plain" data-act="back">Career</button></div>
    `,
      true,
    );
    on(panel, '[data-act="play"]', () => {
      closePanel();
      host.playTable(slot, career, playing);
    });
    on(panel, '[data-act="withdraw"]', () => confirmWithdraw(slot));
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  function confirmWithdraw(slot: number): void {
    const career = read(slot);
    const def = career?.tournament && tournamentById(career.tournament.id);
    if (!career || !def) return showDashboard(slot);
    const panel = openPanel(`
      <h2>Withdraw from the ${esc(def.name)}?</h2>
      <p class="sub">You go out at this stage. ${def.special?.kind === 'club' ? `The hosting cost of ${formatMoney(def.entryFee)}` : def.special?.kind === 'legend' ? `The stake of ${formatMoney(def.entryFee)}` : `The entry fee`} is not paid back.</p>
      <div class="btn-row">
        <button class="btn plain" data-act="stay">Stay in</button>
        <button class="btn" data-act="go">Withdraw</button>
      </div>
    `);
    on(panel, '[data-act="stay"]', () => showHub(slot));
    on(panel, '[data-act="go"]', () => host.withdraw(slot, career));
  }

  /** Shown while the computer players finish their tables. */
  function showWaiting(text: string): void {
    openPanel(`<div class="logo"><h1>One moment</h1><p class="sub">${esc(text)}</p></div><div class="waiting"><i></i><i></i><i></i></div>`);
  }

  /** Shown when a stage is over: every table, and whether the player goes through. */
  function showStage(slot: number, s: StageOutcome): void {
    const career = read(slot);
    if (!career) return showSlots();
    const final = s.stage === s.def.stageRounds.length - 1;
    if (final && s.outcome) return showOutcome(slot, s.outcome);
    const panel = openPanel(
      `
      <div class="logo"><h1>${s.advanced ? 'You go through' : 'You are out'}</h1><p class="sub">${esc(s.def.name)} · ${stageName(s.def, s.stage)}</p></div>
      <h3>Your table</h3>
      <ul class="tables">${tableLine(career, s.tables[0])}</ul>
      ${s.tables.length > 1 ? `<h3>Other tables</h3><ul class="tables">${s.tables.slice(1).map((r) => tableLine(career, r)).join('')}</ul>` : ''}
      <div class="btn-row"><button class="btn" data-act="onward">${s.advanced ? `On to the ${stageName(s.def, s.stage + 1).toLowerCase()}` : 'See how it ended'}</button></div>
    `,
      true,
    );
    on(panel, '[data-act="onward"]', () => (s.outcome ? showOutcome(slot, s.outcome) : showHub(slot)));
  }

  /** Where the second button of the outcome screen goes, for the kinds that have their own screen. */
  const MORE: Record<string, string> = { club: 'My club', legend: 'Legends' };

  /** Shown when the tournament is over for the player. */
  function showOutcome(slot: number, o: TournamentOutcome): void {
    const career = read(slot);
    if (!career) return showSlots();
    const legend = o.def.special?.kind === 'legend' ? rosterPlayer(o.def.special.fieldIds?.[0] ?? '') : undefined;
    const title = legend ? (o.place === 1 ? `You defeated ${legend.name}` : `${legend.name} is not defeated`) : o.place === 1 ? `You won the ${o.def.name}` : o.place ? `${place(o.place)} place` : `Out in the ${stageName(o.def, o.stage).toLowerCase()}`;
    const moved = o.worldBefore - o.worldAfter;
    const news = newsHtml(career);
    if (news) write(slot, career);
    const panel = openPanel(`
      <div class="logo">${o.place === 1 ? `<div class="trophy">${trophySvg()}</div>` : ''}<h1>${esc(title)}</h1><p class="sub">${esc(o.def.name)} · champion: ${nameOf(career, o.champion)}</p></div>
      <h3>Final table</h3>
      <ul class="lines three">${o.finalTable.ids.map((id, i) => `<li class="${id === YOU ? 'me' : ''}"><span>${place(i + 1)} · ${nameOf(career, id)}</span><span>${points(o.finalTable.scores[i])}</span><span>${formatMoney(prizeFor(o.def, i + 1))}</span></li>`).join('')}</ul>
      <ul class="lines">
        <li><span>Prize</span><span class="${signedClass(o.prize)}">${formatMoney(o.prize, true)}</span></li>
        <li><span>Reputation</span><span class="${signedClass(o.reputation)}">+${o.reputation.toLocaleString()}</span></li>
        <li><span>World ranking</span><span>Number ${o.worldAfter}${moved > 0 ? ` <span class="up">(up ${moved})</span>` : moved < 0 ? ` <span class="down">(down ${-moved})</span>` : ''}</span></li>
        <li class="total"><span>Balance</span><span>${formatMoney(career.wallet)}</span></li>
      </ul>
      ${o.rankAfter.level > o.rankBefore.level ? `<p class="notice good">New rank: <b>${o.rankAfter.name}</b>.</p>` : ''}
      ${o.opened ? `<p class="notice good">You are invited to the <b>${esc(o.opened.name)}</b>.</p>` : ''}
      ${earned(o.achievements)}
      ${news}
      <div class="btn-row">
        <button class="btn plain" data-act="home">Career</button>
        <button class="btn" data-act="more">${MORE[o.def.special?.kind ?? ''] ?? (o.def.special ? 'Season calendar' : 'Tournaments')}</button>
      </div>
    `);
    if (o.prize > 0) host.coins();
    on(panel, '[data-act="home"]', () => showDashboard(slot));
    on(panel, '[data-act="more"]', () => {
      const kind = o.def.special?.kind;
      if (kind === 'club') return endgame.showClub(slot);
      if (kind === 'legend') return endgame.showLegends(slot);
      return o.def.special ? depth.showCalendar(slot) : showTournaments(slot);
    });
  }

  function showRankings(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    const rows = worldRanking(career)
      .map((r) => {
        if (r.id === YOU)
          return `<li class="me" data-me><span>${r.place}</span><span><b>${esc(career.name)}</b><small>${rankOf(career.reputation).name} · ${career.stats.tournamentsWon} ${career.stats.tournamentsWon === 1 ? 'title' : 'titles'} · ${formatMoney(career.stats.prizeMoney)} in prizes</small></span><span>${Math.round(r.points).toLocaleString()}</span></li>`;
        const p = rosterPlayer(r.id);
        if (!p) return '';
        const rec = career.people[r.id];
        return `<li><span>${r.place}</span><span><b>${esc(p.name)}</b> <small class="home">${esc(p.home)}</small><small>${personalityLabel(p)}${rec?.titles ? ` · ${rec.titles} ${rec.titles === 1 ? 'title' : 'titles'}` : ''}${rec?.earnings ? ` · ${formatMoney(rec.earnings)}` : ''} · ${versus(career, r.id)}</small></span><span>${Math.round(r.points).toLocaleString()}</span></li>`;
      })
      .join('');
    const mine = worldRank(career);
    const moved = career.rankPrevious - mine;
    const panel = openPanel(
      `
      <h2>World ranking</h2>
      <p class="sub">You are number ${mine} of ${ROSTER.length + 1}${moved > 0 ? `, up ${moved} since your last tournament` : moved < 0 ? `, down ${-moved} since your last tournament` : ''}. Your best place is ${Math.min(career.rankBest, mine)}. Points come from tournaments, and old points fade.</p>
      <ul class="ranking scroll"><li class="head"><span>#</span><span>Player</span><span>Points</span></li>${rows}</ul>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.querySelector('[data-me]')?.scrollIntoView({ block: 'center' });
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  function trophySvg(): string {
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6h20v10a10 10 0 0 1-20 0z" fill="#d9b45a" stroke="#8a6a22" stroke-width="2"/><path d="M14 9H7a7 7 0 0 0 8 9M34 9h7a7 7 0 0 1-8 9" fill="none" stroke="#8a6a22" stroke-width="2.5"/><path d="M21 26h6v8h-6z" fill="#b8912f"/><path d="M14 34h20v6H14z" fill="#5c120d"/></svg>`;
  }

  function showCabinet(slot: number): void {
    const career = read(slot);
    if (!career) return showSlots();
    const trophies = TOURNAMENTS.map((def) => {
      const t = career.trophies[def.id];
      return `<div class="cup${t ? '' : ' none'}">${trophySvg()}<b>${esc(def.name)}</b><span>${t ? `${t.wins === 1 ? 'Won' : `Won ${t.wins} times`} · first on ${date(t.firstAt)}` : 'Not won yet'}</span></div>`;
    }).join('');
    const events = depth.eventTrophies(career);
    const list = ACHIEVEMENTS.map((a) => {
      const at = career.achievements[a.id];
      return `<li class="${at ? 'done' : ''}"><span><b>${esc(a.name)}</b><small>${esc(a.text)}</small></span><span>${at ? date(at) : '—'}</span></li>`;
    }).join('');
    const panel = openPanel(
      `
      <h2>Trophies and achievements</h2>
      <h3>Trophy cabinet · ${TOURNAMENTS.filter((t) => career.trophies[t.id]).length} of ${TOURNAMENTS.length}</h3>
      <div class="cups">${trophies}</div>
      ${events.length ? `<h3>Event trophies · ${events.length}</h3><div class="cups">${events.map((e) => `<div class="cup">${trophySvg()}<b>${esc(e.def.name)}</b><span>${e.wins === 1 ? 'Won' : `Won ${e.wins} times`}</span></div>`).join('')}</div>` : ''}
      <h3>Achievements · ${Object.keys(career.achievements).length} of ${ACHIEVEMENTS.length}</h3>
      <ul class="lines achievements">${list}</ul>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    on(panel, '[data-act="back"]', () => showDashboard(slot));
  }

  const shop = createShopScreens({ host, read, write, header, showDashboard, showSlots });
  const depth = createDepthScreens({ host, read, write, header, showDashboard, showSlots, showHub, showTournaments });
  const endgame = createEndgameScreens({ host, read, write, header, showDashboard, showSlots, showHub, showTournaments });

  return { showSlots, showDashboard, showSettlement, showHub, showStage, showWaiting, showShop: shop.showShop, showRoom: shop.showRoom };
}

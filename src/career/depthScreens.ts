/** Screens of the wider career: season calendar, world map, destinations, rivals, sponsors and challenges. The rules are in depth.ts. */
import { defending } from './endgame';
import { personalityLabel } from '../engine/personalities';
import { closePanel, esc, on, openPanel } from '../ui/panel';
import { miniTile } from '../ui/tileArt';
import { RANKS, type TournamentDef } from './config';
import { rosterPlayer } from './roster';
import { buyIn, formatMoney, rankOf, venueAccess, type Career } from './career';
import { CAREER } from './config';
import { challengesNow, cityVenue, destinationAccess, drawLocals, eventStatus, goalText, heat, localsOf, nextEventDay, refreshChallenges, rest, rivalsOf, seasonEvents, signSponsor, sponsorAccess, sponsorById, takeNews, type SeasonReview } from './depth';
import { mapSvg } from './mapArt';
import { itemById } from './shop';
import type { ShopContext } from './shopScreens';
import { prizeFor, roundsText, stageName, tournamentAccess, tournamentById } from './tournament';
import { DESTINATIONS, MILESTONES, SEASON, SPECIAL_EVENTS, SPONSORS, destinationByCode } from './world';

export interface DepthContext extends ShopContext {
  showHub(slot: number): void;
  showTournaments(slot: number): void;
}

const signedClass = (n: number): string => (n > 0 ? 'up' : n < 0 ? 'down' : '');
const place = (n: number): string => (n <= 0 ? 'out before the final' : (['won', '2nd', '3rd'][n - 1] ?? `${n}th`));
const KIND: Record<string, string> = { city: 'City event', invitational: 'Invitational', rival: "Rival's match" };

/** Things to tell the player, shown once. The caller saves the career afterwards. */
export function newsHtml(career: Career): string {
  return takeNews(career)
    .map((n) => `<p class="notice good">${esc(n.text)}</p>`)
    .join('');
}

export function createDepthScreens(ctx: DepthContext) {
  const { host, read, write } = ctx;

  /** One calendar event, with a button when it can be entered now. */
  function eventRow(career: Career, def: TournamentDef): string {
    const sp = def.special!;
    const status = eventStatus(career, def);
    const access = tournamentAccess(career, def);
    const done = career.season.done[def.id];
    const where = sp.home ? destinationByCode(sp.home)?.city : '';
    const state: Record<string, string> = {
      played: done === -1 ? 'You are in it' : `Played: ${place(done)}`,
      missed: 'Missed. It returns next season.',
      coming: `Starts on day ${sp.days[0]}`,
      closed: '',
      open: `Open until day ${sp.days[1]}`,
    };
    return `<div class="venue${access.open ? '' : ' locked'}" data-event="${def.id}">
      <div class="day"><small>Days</small>${sp.days[0]}–${sp.days[1]}</div>
      <div class="venue-text">
        <b>${esc(def.name)} <small>${KIND[sp.kind]}${where ? ` · ${where}` : ''}</small></b>
        <span>${esc(def.blurb)}</span>
        <span>${def.players} players · ${defending(career, def) ? 'no entry fee for the defending champion' : def.entryFee ? `entry ${formatMoney(def.entryFee)}` : 'no entry fee'} · first prize ${formatMoney(prizeFor(def, 1))} · ${def.stageRounds.map((r, i) => `${stageName(def, i).toLowerCase()}: ${roundsText(r)}`).join(', ')}</span>
        ${state[status] ? `<span class="${status === 'open' ? 'won' : ''}">${state[status]}</span>` : ''}
        ${!access.open && status !== 'played' && status !== 'missed' && status !== 'coming' ? `<span class="why">${access.reason}</span>` : ''}
      </div>
      ${access.open ? `<button class="btn small green" data-enter="${def.id}">Enter</button>` : `<span class="lock">${status === 'played' ? 'Played' : status === 'open' ? 'Not now' : status}</span>`}
    </div>`;
  }

  function wireEvents(panel: HTMLElement, slot: number, career: Career): void {
    on(panel, '[data-enter]', (el) => {
      const def = tournamentById(el.dataset.enter!);
      if (!def || !tournamentAccess(career, def).open) return;
      host.enter(slot, career, def);
      ctx.showHub(slot);
    });
  }

  function showCalendar(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    if (career.review) return showReview(slot);
    const s = career.season;
    const busy = !!career.active || !!career.tournament;
    const next = nextEventDay(career);
    const st = s.stats;
    const panel = openPanel(
      `
      <h2>Season ${s.number}</h2>
      <p class="sub">Day ${s.day} of ${SEASON.days}. A casual game takes one day. A tournament takes one day for each stage. Nothing here waits for the real clock.</p>
      <div class="rep-bar season-bar"><i style="width:${((s.day / SEASON.days) * 100).toFixed(1)}%"></i></div>
      <ul class="lines">
        <li><span>Games this season</span><span>${st.gamesWon} won of ${st.games}</span></li>
        <li><span>Tournaments this season</span><span>${st.titles} won of ${st.tournaments}</span></li>
        <li><span>Money at casual tables this season</span><span class="${signedClass(st.tableMoney)}">${formatMoney(st.tableMoney, true)}</span></li>
      </ul>
      <h3>Events of the season</h3>
      <p class="sub">An event you miss comes back next season. The ten tournaments of the ladder are not on the calendar: they can be entered on any day.</p>
      <div class="venues">${seasonEvents(career).map((e) => eventRow(career, e)).join('')}</div>
      <div class="notice">
        <span>${busy ? 'Finish the game or the tournament you are in before you rest.' : next ? `The next event you are asked to starts on day ${next}.` : 'No more events are open to you this season. Resting ends the season and gives the season awards.'}</span>
        <div class="btn-row"><button class="btn plain" data-act="rest"${busy ? ' disabled' : ''}>${next ? `Rest until day ${next}` : 'Rest until the season ends'}</button></div>
      </div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button><button class="btn gold" data-act="ladder">Tournaments</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'calendar';
    wireEvents(panel, slot, career);
    on(panel, '[data-act="rest"]', () => {
      rest(career, Date.now());
      write(slot, career);
      showCalendar(slot);
    });
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
    on(panel, '[data-act="ladder"]', () => ctx.showTournaments(slot));
  }

  /** Shown once when a season has ended. */
  function showReview(slot: number): void {
    const career = read(slot);
    const r: SeasonReview | null | undefined = career?.review;
    if (!career || !r) return career ? showCalendar(slot) : ctx.showSlots();
    const total = r.awards.reduce((sum, a) => sum + a.money, 0);
    const panel = openPanel(`
      <div class="logo"><h1>Season ${r.season} is over</h1><p class="sub">You finished at number ${r.worldRank} in the world ranking.</p></div>
      <ul class="lines">
        <li><span>Games</span><span>${r.stats.gamesWon} won of ${r.stats.games}</span></li>
        <li><span>Tournaments</span><span>${r.stats.titles} won of ${r.stats.tournaments}</span></li>
        <li><span>Final tables</span><span>${r.stats.finals}</span></li>
        <li><span>Prize money</span><span>${formatMoney(r.stats.prize)}</span></li>
        <li><span>Money at casual tables</span><span class="${signedClass(r.stats.tableMoney)}">${formatMoney(r.stats.tableMoney, true)}</span></li>
      </ul>
      <h3>Season awards</h3>
      ${
        r.awards.length
          ? `<ul class="lines achievements">${r.awards.map((a) => `<li class="done"><span><b>${esc(a.def.name)}</b><small>${esc(a.def.text)}</small></span><span class="up">${formatMoney(a.money, true)}</span></li>`).join('')}<li class="total"><span>Awards in total</span><span>${formatMoney(total, true)}</span></li></ul>`
          : `<p class="sub">No awards this season. Play more games, win a tournament or climb the world ranking to earn them.</p>`
      }
      ${r.sponsor ? `<p class="notice">${esc(r.sponsor)}</p>` : ''}
      ${r.takings ? `<p class="notice good" data-takings>Your club's takings of ${formatMoney(r.takings)} were paid into your wallet.</p>` : ''}
      ${r.lost?.length ? `<p class="notice" data-lost>You did not win ${r.lost.length === 1 ? 'this title' : 'these titles'} again this season, so you no longer hold ${r.lost.length === 1 ? 'it' : 'them'}: ${r.lost.map(esc).join(', ')}. The trophies stay in your cabinet.</p>` : ''}
      <p class="sub">Season ${r.season + 1} starts now. Every event is back on the calendar.</p>
      <div class="btn-row"><button class="btn" data-act="on">Start season ${r.season + 1}</button></div>
    `);
    panel.dataset.screen = 'season-review';
    if (total > 0) host.coins();
    on(panel, '[data-act="on"]', () => {
      career.review = null;
      write(slot, career);
      ctx.showDashboard(slot);
    });
  }

  function showMap(slot: number, chosen = ''): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const level = rankOf(career.reputation).level;
    const won = DESTINATIONS.filter((d) => (career.cityWins[d.code] ?? 0) > 0).length;
    const rows = DESTINATIONS.map((d) => {
      const access = destinationAccess(career, d);
      const cup = SPECIAL_EVENTS.find((e) => e.special!.home === d.code)!;
      return `<div class="venue${access.open ? '' : ' locked'}${d.code === chosen ? ' chosen' : ''}" data-row="${d.code}">
        <div class="venue-text">
          <b>${esc(d.city)} <small>${d === DESTINATIONS[0] ? 'Home' : `${d.stake}x stake`}</small></b>
          <span>${esc(d.blurb)}</span>
          <span>${localsOf(d).length} local players · ${esc(cup.name)} on days ${cup.special!.days[0]}–${cup.special!.days[1]}${career.trophies[cup.id] ? ' · <span class="won">won</span>' : ''}</span>
          ${(career.cityWins[d.code] ?? 0) > 0 ? `<span>Games won here: ${career.cityWins[d.code]}</span>` : ''}
          ${access.open ? '' : `<span class="why">${access.reason}</span>`}
        </div>
        ${access.open ? `<button class="btn small green" data-go="${d.code}">Go</button>` : `<span class="lock">Locked</span>`}
      </div>`;
    }).join('');
    const panel = openPanel(
      `
      <h2>World map</h2>
      <p class="sub">${DESTINATIONS.filter((d) => d.rank <= level).length} of ${DESTINATIONS.length} destinations are open to you. You have won a game in ${won}. A higher career rank opens more. Travelling costs nothing and takes no time.</p>
      <div class="map">${mapSvg(career, chosen)}</div>
      <div class="venues">${rows}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'map';
    const pick = (code: string) => {
      const d = destinationByCode(code);
      if (!d) return;
      if (destinationAccess(career, d).open) return showDestination(slot, code);
      showMap(slot, code);
      document.querySelector(`[data-row="${code}"]`)?.scrollIntoView({ block: 'center' });
    };
    panel.querySelectorAll<SVGGElement>('[data-city]').forEach((pin) => {
      pin.addEventListener('click', () => pick(pin.dataset.city!));
      pin.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && pick(pin.dataset.city!));
    });
    on(panel, '[data-go]', (el) => showDestination(slot, el.dataset.go!));
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  function showDestination(slot: number, code: string): void {
    const career = read(slot);
    const d = destinationByCode(code);
    if (!career || !d || !destinationAccess(career, d).open) return career ? showMap(slot) : ctx.showSlots();
    const locals = localsOf(d);
    const sample = cityVenue(d, [locals[0].name, locals[1].name]);
    const access = venueAccess(career, sample);
    const busy = !!career.active || !!career.tournament;
    const cup = SPECIAL_EVENTS.find((e) => e.special!.home === d.code)!;
    const record = career.stats.venues[sample.id];
    const panel = openPanel(
      `
      <h2>${esc(d.city)}</h2>
      <p class="sub">${esc(d.blurb)}</p>
      <div class="venue">
        <div class="venue-text">
          <b>${esc(sample.name)} <small>${sample.difficulty}</small></b>
          <span>One East round against two local players, drawn by lot. ${d.stake}x stake · ${formatMoney(d.stake * CAREER.pointValue)} a point · bring ${formatMoney(buyIn(sample))}.</span>
          ${record ? `<span>Your record here: ${record.wins} won of ${record.games} · ${formatMoney(record.net, true)}</span>` : ''}
          ${busy ? `<span class="why">Finish the game or the tournament you are in first.</span>` : access.open ? '' : `<span class="why">${access.reason}</span>`}
        </div>
        ${!busy && access.open ? `<button class="btn small green" data-act="sit">Sit down</button>` : `<span class="lock">Not now</span>`}
      </div>
      <h3>The city event</h3>
      <div class="venues">${eventRow(career, cup)}</div>
      <p class="sub">The winner may carry the title "${esc(itemById(`title-city-${d.code}`)?.name ?? '')}".</p>
      <h3>Local players</h3>
      <div class="venues">${locals
        .map((p) => {
          const r = career.people[p.id];
          return `<div class="venue"><div class="avatar">${miniTile(p.avatar, false)}</div><div class="venue-text"><b>${esc(p.name)}${r?.rival ? ' <small>Rival</small>' : ''}</b><span>${personalityLabel(p)}</span><span>${r && r.games > 0 ? `You finished ahead ${r.ahead} of ${r.games}` : 'Not met yet'}</span></div></div>`;
        })
        .join('')}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">World map</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'destination';
    wireEvents(panel, slot, career);
    on(panel, '[data-act="sit"]', () => {
      closePanel();
      host.play(slot, career, cityVenue(d, drawLocals(d, Math.random)), false);
    });
    on(panel, '[data-act="back"]', () => showMap(slot));
  }

  function showRivals(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const rivals = rivalsOf(career);
    const match = career.season.rival ? tournamentById(career.season.rival) : undefined;
    const ids = new Set(rivals.map((r) => r.player.id));
    const others = Object.entries(career.people)
      .filter(([id, r]) => !ids.has(id) && r.games > 0)
      .sort((a, b) => heat(b[1]) - heat(a[1]))
      .slice(0, 5);
    const line = (label: string, value: string) => `<li><span>${label}</span><span>${value}</span></li>`;
    const cards = rivals
      .map(({ player: p, record: r }) => {
        const streak = r.streak ?? 0;
        return `<div class="rival">
          <div class="venue"><div class="avatar">${miniTile(p.avatar, false)}</div><div class="venue-text"><b>${esc(p.name)} <small>${esc(p.home)}</small></b><span>${personalityLabel(p)}</span></div></div>
          <ul class="lines">
            ${line('Games and tournament tables together', String(r.games))}
            ${line('You finished ahead', `${r.ahead} · behind or level ${r.games - r.ahead}`)}
            ${line('Money at casual tables you shared', `<span class="${signedClass(r.money ?? 0)}">${formatMoney(r.money ?? 0, true)}</span>`)}
            ${line('Tournament tables together', String(r.meetings ?? 0))}
            ${line('Your run against them now', streak > 0 ? `Ahead ${streak} in a row` : 'None')}
            ${line('Your biggest victory', (r.bestMargin ?? 0) > 0 ? `${r.bestMargin!.toLocaleString()} points ahead` : '—')}
            ${line('Your heaviest defeat', (r.worstMargin ?? 0) < 0 ? `${(-r.worstMargin!).toLocaleString()} points behind` : '—')}
          </ul>
        </div>`;
      })
      .join('');
    const panel = openPanel(
      `
      <h2>Rivals</h2>
      <p class="sub">A rival is a player you meet again and again, most of all in close games and at tournament tables. You can have three at a time.</p>
      ${cards || `<p class="notice">You have no rival yet. Play the same people a few times and one will appear.</p>`}
      ${match ? `<h3>This season</h3><div class="venues">${eventRow(career, match)}</div>` : rivals.length ? `<p class="sub">Your top rival will ask you for a match next season.</p>` : ''}
      ${others.length ? `<h3>Players you meet often</h3><ul class="lines three">${others.map(([id, r]) => `<li><span>${esc(itemName(id))}</span><span>${r.games} ${r.games === 1 ? 'game' : 'games'}</span><span>ahead ${r.ahead}</span></li>`).join('')}</ul>` : ''}
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'rivals';
    wireEvents(panel, slot, career);
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  const itemName = (rosterId: string): string => {
    const p = rosterPlayer(rosterId);
    return p ? `${p.name} · ${p.home}` : '?';
  };

  function showSponsors(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const contract = career.sponsor;
    const mine = contract && sponsorById(contract.id);
    const first = SPONSORS[0];
    const rows = SPONSORS.map((s) => {
      const access = sponsorAccess(career, s);
      const gift = [s.signingGift && `${itemById(s.signingGift)?.name} at signing`, s.gift && `${itemById(s.gift)?.name} with the bonus`].filter(Boolean).join(', ');
      return `<div class="venue${access.open || mine === s ? '' : ' locked'}" data-sponsor="${s.id}">
        <div class="venue-text">
          <b>${esc(s.name)} <small>${s.trade}</small></b>
          <span>${esc(s.blurb)}</span>
          <span>${formatMoney(s.fee)} at signing · ${formatMoney(s.bonus)} bonus${gift ? ` · ${esc(gift)}` : ''}</span>
          <span>Goal: ${esc(goalText(s))}</span>
          ${access.open || mine === s ? '' : `<span class="why">${access.reason}</span>`}
        </div>
        ${mine === s ? `<span class="lock">Your sponsor</span>` : access.open ? `<button class="btn small gold" data-sign="${s.id}">Sign</button>` : `<span class="lock">Locked</span>`}
      </div>`;
    }).join('');
    const panel = openPanel(
      `
      <h2>Sponsors</h2>
      <p class="sub">A sponsor pays a fee when you sign and a bonus when you meet their goal. A contract runs to the end of the season, and you can have one each season. Sponsors start to make offers at the rank ${RANKS[first.rank - 1].name}.</p>
      ${
        mine && contract
          ? `<div class="notice${contract.done ? ' good' : ''}"><b>${esc(mine.name)}</b> · ${esc(goalText(mine))}<br>${contract.done ? `Goal met. The bonus of ${formatMoney(mine.bonus)} has been paid.` : mine.goal === 'topRank' ? 'This is judged when the season ends.' : `${contract.count} of ${mine.count} so far. ${SEASON.days - career.season.day + 1} days of the season are left.`}</div>`
          : ''
      }
      <div class="venues">${rows}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'sponsors';
    on(panel, '[data-sign]', (el) => {
      const def = sponsorById(el.dataset.sign!);
      if (def && signSponsor(career, def, Date.now())) {
        write(slot, career);
        host.coins();
      }
      showSponsors(slot);
    });
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  function showChallenges(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    refreshChallenges(career, Date.now());
    write(slot, career);
    const all = challengesNow(career);
    const row = (v: (typeof all)[number]) =>
      `<li class="${v.done ? 'done' : ''}"><span><b>${esc(v.text)}</b><small>${formatMoney(v.money)} and ${v.reputation} reputation</small></span><span>${v.done ? 'Done' : `${v.progress} of ${v.def.target}`}</span></li>`;
    const milestones = MILESTONES.map((m) => {
      const at = career.milestones[m.id];
      return `<li class="${at ? 'done' : ''}"><span><b>${esc(m.name)}</b><small>${esc(m.text)} ${formatMoney(m.money)} and ${m.reputation} reputation.</small></span><span>${at ? 'Done' : '—'}</span></li>`;
    }).join('');
    const panel = openPanel(
      `
      <h2>Challenges</h2>
      <p class="sub">Challenges are extra goals. The reward is paid as soon as a challenge is met. Rewards grow with your career rank.</p>
      <h3>Today</h3>
      <p class="sub">Three new ones each day, at midnight.</p>
      <ul class="lines achievements" data-list="daily">${all.filter((v) => !v.weekly).map(row).join('')}</ul>
      <h3>This week</h3>
      <p class="sub">Three new ones each Monday.</p>
      <ul class="lines achievements" data-list="weekly">${all.filter((v) => v.weekly).map(row).join('')}</ul>
      <h3>Career milestones · ${Object.keys(career.milestones).length} of ${MILESTONES.length}</h3>
      <ul class="lines achievements" data-list="milestones">${milestones}</ul>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'challenges';
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  /** Calendar events won, for the trophy cabinet. */
  const eventTrophies = (career: Career): { def: TournamentDef; wins: number }[] =>
    SPECIAL_EVENTS.filter((e) => career.trophies[e.id]).map((def) => ({ def, wins: career.trophies[def.id].wins }));

  /** One line about the season for the dashboard. */
  function seasonLine(career: Career): string {
    const open = seasonEvents(career).filter((e) => eventStatus(career, e) === 'open');
    const next = nextEventDay(career);
    return `Season ${career.season.number} · day ${career.season.day} of ${SEASON.days}${open.length ? ` · open now: ${open.map((e) => esc(e.name)).join(', ')}` : next ? ` · next event on day ${next}` : ''}`;
  }

  return { showCalendar, showReview, showMap, showDestination, showRivals, showSponsors, showChallenges, eventTrophies, seasonLine };
}

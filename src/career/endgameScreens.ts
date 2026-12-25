/** Screens of the endgame: the player's club, the legends and the Hall of Fame. The rules are in endgame.ts. */
import { personalityLabel } from '../engine/personalities';
import { closePanel, esc, on, openPanel } from '../ui/panel';
import { miniTile } from '../ui/tileArt';
import { CAREER, TOURNAMENTS } from './config';
import { buyIn, formatMoney, venueAccess, type Access, type Career } from './career';
import type { DepthContext } from './depthScreens';
import { eventName } from './depth';
import { CLUB, LEGENDS } from './endgameData';
import { CLUB_OPEN_SIZES, buyClub, buyTable, clubAccess, clubOpenId, clubVenue, collect, dailyIncome, drawMembers, hallProgress, hire, inHall, inviteMember, legendAccess, legendBeaten, legendMatchId, memberAccess, memberCandidates, memberFee, moveClub, moveOffer, prestige, renameClub, renovate, renovationOffer, staffAccess, stars, studentOf, tableOffer, tierOfClub, type ClubOffer } from './endgame';
import { rosterPlayer } from './roster';
import { prizeFor, tournamentAccess, tournamentById } from './tournament';
import { SEASON } from './world';

const starText = (n: number): string => '★'.repeat(n) + '☆'.repeat(5 - n);

export function createEndgameScreens(ctx: DepthContext) {
  const { host, read, write } = ctx;

  /** A row for something that can be bought once the money is there. */
  function offerRow(title: string, text: string, price: number, access: Access, act: string, done = ''): string {
    return `<div class="venue${access.open ? '' : ' locked'}">
      <div class="venue-text"><b>${esc(title)}</b><span>${esc(text)}</span><span>${done || formatMoney(price)}${!done && !access.open ? ` · <span class="why">${access.reason}</span>` : ''}</span></div>
      ${done ? `<span class="lock">Done</span>` : access.open ? `<button class="btn small gold" data-do="${act}">Buy</button>` : `<span class="lock">Locked</span>`}
    </div>`;
  }

  function showClub(slot: number, note = ''): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const club = career.club;
    if (!club) return showBuyClub(slot);
    const tier = tierOfClub(club);
    const income = dailyIncome(club);
    const busy = !!career.active || !!career.tournament;
    const guests = drawMembers(career, Math.random);
    const venue = clubVenue(career, guests)!;
    const play = venueAccess(career, venue);
    const move = moveOffer(career);
    const table = tableOffer(career);
    const work = renovationOffer(career);
    const need = CLUB.stars[stars(club)] as number | undefined;
    const offer = (o: ClubOffer | null, title: string, text: string, act: string, doneText: string) => (o ? offerRow(title, text, o.price, o.access, act) : offerRow(title, text, 0, { open: true }, act, doneText));
    const staff = CLUB.staff.map((s) => {
      const hired = club.staff.includes(s.id);
      return offerRow(s.name, `${s.text} ${s.income ? `Tables earn ${Math.round(s.income * 100)}% more. ` : ''}Wage ${formatMoney(s.wage)} a day.`, s.hire, staffAccess(career, s), `hire:${s.id}`, hired ? 'Hired' : '');
    });
    const members = club.members
      .map((id) => rosterPlayer(id))
      .filter(Boolean)
      .map((p) => `<div class="venue"><div class="avatar">${miniTile(p!.avatar, false)}</div><div class="venue-text"><b>${esc(p!.name)} <small>${esc(p!.home)}</small></b><span>${personalityLabel(p!)}</span></div><span class="lock">Member</span></div>`);
    const candidates = memberCandidates(career)
      .slice(0, 6)
      .map((p) => {
        const access = memberAccess(career, p);
        return `<div class="venue${access.open ? '' : ' locked'}"><div class="avatar">${miniTile(p.avatar, false)}</div><div class="venue-text"><b>${esc(p.name)} <small>${esc(p.home)}</small></b><span>${personalityLabel(p)} · ${formatMoney(memberFee(p))} to join</span>${access.open ? '' : `<span class="why">${access.reason}</span>`}</div>${access.open ? `<button class="btn small gold" data-do="invite:${p.id}">Invite</button>` : `<span class="lock">Not now</span>`}</div>`;
      });
    const opens = CLUB_OPEN_SIZES.map((size) => {
      const def = tournamentById(clubOpenId(career, size))!;
      const access = tournamentAccess(career, def);
      return `<div class="venue${access.open ? '' : ' locked'}" data-open="${size}">
        <div class="venue-text"><b>${esc(def.name)} <small>${size} players</small></b><span>Hosting costs ${formatMoney(def.entryFee)}. Prizes ${formatMoney(prizeFor(def, 1))}, ${formatMoney(prizeFor(def, 2))}, ${formatMoney(prizeFor(def, 3))}. Your house members are seated first.</span>${access.open ? '' : `<span class="why">${access.reason}</span>`}</div>
        ${access.open ? `<button class="btn small green" data-host="${size}">Host</button>` : `<span class="lock">Not now</span>`}
      </div>`;
    });
    const panel = openPanel(
      `
      <h2>${esc(club.name)}</h2>
      <p class="sub">${esc(tier.name)} · <span class="stars" aria-label="${stars(club)} of 5 stars">${starText(stars(club))}</span> · prestige ${prestige(club)}${need !== undefined ? ` · ${need - prestige(club)} more for the next star` : ''}. Running the club is optional. It never costs you money by itself.</p>
      ${note}
      <div class="notice">
        <span>In the till: <b class="balance" data-till>${formatMoney(club.till)}</b>. The ${club.tables} tables take ${formatMoney(income.tables)} a day${income.wages ? `, and the staff cost ${formatMoney(income.wages)}` : ''}. That leaves ${formatMoney(income.net)} for each day of the season.</span>
        <div class="btn-row"><button class="btn plain" data-do="collect"${club.till > 0 ? '' : ' disabled'}>Collect ${formatMoney(club.till)}</button></div>
      </div>
      <h3>Play</h3>
      <div class="venues">
        <div class="venue${!busy && play.open ? '' : ' locked'}">
          <div class="venue-text"><b>A private game <small>${tier.stake}x stake</small></b><span>One East round on your own table, with two house members drawn by lot. ${formatMoney(tier.stake * CAREER.pointValue)} a point · you need ${formatMoney(buyIn(venue))}.</span>${busy ? `<span class="why">Finish the game or the tournament you are in first.</span>` : play.open ? '' : `<span class="why">${play.reason}</span>`}</div>
          ${!busy && play.open ? `<button class="btn small green" data-do="play">Sit down</button>` : `<span class="lock">Not now</span>`}
        </div>
        ${opens.join('')}
      </div>
      <p class="sub">The club can hold each of its tournaments once a season. It has hosted ${club.hosted} so far.</p>
      <h3>Premises</h3>
      <div class="venues">
        ${offer(move, move ? `Move to a ${move.name.toLowerCase()}` : 'Premises', move ? `${CLUB.tiers[club.tier + 1].text} Up to ${CLUB.tiers[club.tier + 1].maxTables} tables, and everything comes along.` : 'This is the grandest club there is.', 'move', 'The grandest')}
        ${offer(table, `Tables: ${club.tables} of ${tier.maxTables}`, 'One more table earns more each day and makes room for one more house member. A tournament needs a table for every three players.', 'table', 'Full')}
        ${offer(work, work ? `Renovation: ${work.name}` : 'Renovation', work ? 'Adds prestige.' : 'Every renovation is done.', 'renovate', 'All done')}
      </div>
      <h3>Staff</h3>
      <div class="venues">${staff.join('')}</div>
      <h3>House members · ${club.members.length} of ${club.tables}</h3>
      <p class="sub">Notable players who play at your club. They add prestige, sit down at your private games and are seated first in your tournaments. Only Experts and Masters you have finished ahead of will join.</p>
      <div class="venues">${members.join('')}${candidates.join('')}</div>
      ${members.length + candidates.length === 0 ? `<p class="sub">Nobody to ask yet. Finish ahead of an Expert or a Master first.</p>` : ''}
      <div class="field stack"><label for="club-name">Club name</label><input id="club-name" class="text-input" maxlength="24" autocomplete="off" value="${esc(club.name)}" /></div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button><button class="btn plain" data-do="rename">Change the name</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'club';
    const again = (text = '') => {
      const top = panel.scrollTop;
      write(slot, career);
      showClub(slot, text ? `<p class="notice good">${esc(text)}</p>` : '');
      const next = document.querySelector<HTMLElement>('.overlay .panel');
      if (next) next.scrollTop = top;
    };
    on(panel, '[data-do]', (el) => {
      const [act, id] = el.dataset.do!.split(':');
      const now = Date.now();
      switch (act) {
        case 'collect': {
          const amount = collect(career, now);
          if (amount > 0) host.coins();
          return again(amount > 0 ? `You collected ${formatMoney(amount)}.` : '');
        }
        case 'play':
          closePanel();
          return host.play(slot, career, clubVenue(career, guests)!, false);
        case 'move':
          return again(moveClub(career, now) ? `The club has moved. It is now a ${tierOfClub(career.club!).name.toLowerCase()}.` : '');
        case 'table':
          return again(buyTable(career, now) ? 'A new table is in.' : '');
        case 'renovate':
          return again(renovate(career, now) ? 'The renovation is finished.' : '');
        case 'hire': {
          const s = CLUB.staff.find((x) => x.id === id);
          return again(s && hire(career, s, now) ? `You hired a ${s.name.toLowerCase()}.` : '');
        }
        case 'invite': {
          const p = rosterPlayer(id);
          return again(p && inviteMember(career, p, now) ? `${p.name} is now a house member.` : '');
        }
        case 'rename':
          renameClub(career, panel.querySelector<HTMLInputElement>('#club-name')!.value);
          return again('The name is changed.');
      }
    });
    on(panel, '[data-host]', (el) => {
      const def = tournamentById(clubOpenId(career, Number(el.dataset.host)));
      if (!def || !tournamentAccess(career, def).open) return;
      host.enter(slot, career, def);
      ctx.showHub(slot);
    });
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  function showBuyClub(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const access = clubAccess(career);
    const first = CLUB.tiers[0];
    const panel = openPanel(
      `
      <h2>My club</h2>
      <p class="sub">A successful professional can buy premises and run a Mahjong club: add tables, renovate, hire staff, bring in notable players, host private games and hold tournaments. The club earns a modest income each day of the season. It is optional, and it never replaces playing.</p>
      <div class="venues">${CLUB.tiers
        .map(
          (t, i) => `<div class="venue${i === 0 && access.open ? '' : ' locked'}"><div class="venue-text"><b>${t.name} <small>${t.stake}x private games</small></b><span>${t.text} Up to ${t.maxTables} tables.</span><span>${formatMoney(t.price)}${i > 0 ? ' · a club moves here later' : ''}</span>${i === 0 && !access.open ? `<span class="why">${access.reason}</span>` : ''}</div>${i === 0 ? '' : `<span class="lock">Later</span>`}</div>`,
        )
        .join('')}</div>
      ${
        access.open
          ? `<div class="field stack"><label for="club-name">Name your club</label><input id="club-name" class="text-input" maxlength="24" autocomplete="off" placeholder="${esc(career.name)}'s Club" /></div>`
          : ''
      }
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button>${access.open ? `<button class="btn gold" data-act="buy">Buy the ${first.name.toLowerCase()} for ${formatMoney(first.price)}</button>` : ''}</div>
    `,
      true,
    );
    panel.dataset.screen = 'club-buy';
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
    on(panel, '[data-act="buy"]', () => {
      if (buyClub(career, panel.querySelector<HTMLInputElement>('#club-name')!.value, Date.now())) {
        write(slot, career);
        host.coins();
      }
      showClub(slot, `<p class="notice good">The club is yours.</p>`);
    });
  }

  function showLegends(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const beaten = LEGENDS.filter((l) => legendBeaten(career, l)).length;
    const rows = LEGENDS.map((l) => {
      const def = tournamentById(legendMatchId(l))!;
      const asked = legendAccess(career, l);
      const access = tournamentAccess(career, def);
      const wins = career.legendWins[l.id] ?? 0;
      const met = career.people[l.id]?.games ?? 0;
      const student = studentOf(l);
      return `<div class="venue${access.open ? '' : ' locked'}" data-legend="${l.id}">
        <div class="avatar frame-gold">${miniTile(l.avatar, false)}</div>
        <div class="venue-text">
          <b>${esc(l.name)} <small>${esc(l.home)}</small></b>
          <span>${esc(l.story)}</span>
          <span>${personalityLabel({ skill: 'master', style: l.style })} · at the table with ${esc(student.name)} · a full game of three rounds</span>
          <span>Stake ${formatMoney(l.fee)} · the winner takes ${formatMoney(l.fee * 2)} · ${l.reputation.toLocaleString()} reputation for a win</span>
          ${wins ? `<span class="won">Defeated ${wins === 1 ? 'once' : `${wins} times`} in ${met} ${met === 1 ? 'match' : 'matches'}</span>` : met ? `<span>Met ${met === 1 ? 'once' : `${met} times`}, not defeated yet</span>` : ''}
          ${access.open ? '' : `<span class="why">${asked.open ? access.reason : asked.reason}</span>`}
        </div>
        ${access.open ? `<button class="btn small green" data-enter="${def.id}">Challenge</button>` : `<span class="lock">${asked.open ? 'Not now' : 'Locked'}</span>`}
      </div>`;
    }).join('');
    const panel = openPanel(
      `
      <h2>Legends</h2>
      <p class="sub">Five retired champions. Each accepts one match a season from a player who has earned it. You have defeated ${beaten} of ${LEGENDS.length}. A legend plays as a Master: no computer player sees hidden tiles or changes the draw.</p>
      <div class="venues">${rows}</div>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'legends';
    on(panel, '[data-enter]', (el) => {
      const def = tournamentById(el.dataset.enter!);
      if (!def || !tournamentAccess(career, def).open) return;
      host.enter(slot, career, def);
      ctx.showHub(slot);
    });
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  function showHall(slot: number): void {
    const career = read(slot);
    if (!career) return ctx.showSlots();
    const progress = hallProgress(career);
    const done = progress.filter((h) => h.done).length;
    const st = career.stats;
    const held = Object.entries(career.held);
    const line = (label: string, value: string) => `<li><span>${label}</span><span>${value}</span></li>`;
    const panel = openPanel(
      `
      <div class="logo"><h1>Hall of Fame</h1><p class="sub">${inHall(career) ? `${esc(career.name)} is a member of the Hall of Fame.` : `${done} of ${progress.length} of the ultimate career milestones are complete.`}</p></div>
      ${inHall(career) ? `<p class="notice good">Your name is on the wall with the legends. The career goes on for as long as you like.</p>` : ''}
      <ul class="lines achievements" data-list="hall">${progress.map((h) => `<li class="${h.done ? 'done' : ''}"><span><b>${esc(h.def.text)}</b></span><span>${h.done ? 'Done' : '—'}</span></li>`).join('')}</ul>
      <p class="sub">Entering the Hall of Fame gives the Hall of Fame achievement, the title "Hall of Famer", a frame, and the Tiles of the Nine Dragons.</p>
      <h3>On the wall</h3>
      <div class="pick-row wall">${LEGENDS.map((l) => `<div class="wall-name"><div class="avatar frame-gold">${miniTile(l.avatar, false)}</div><span>${esc(l.name)}</span></div>`).join('')}${inHall(career) ? `<div class="wall-name"><div class="avatar frame-hall">${miniTile(career.avatar, false)}</div><span>${esc(career.name)}</span></div>` : ''}</div>
      <h3>Titles you hold</h3>
      ${
        held.length
          ? `<ul class="lines three"><li class="head"><span>Title</span><span>Since</span><span>Defended</span></li>${held.map(([id, h]) => `<li><span>${esc(eventName(id))}${h.last < career.season.number ? ' · <span class="why">to defend this season</span>' : ''}</span><span>season ${h.since}</span><span>${h.defences}</span></li>`).join('')}</ul>`
          : `<p class="sub">You hold no title now. A title is held from the season you win it. It is lost when a season passes without winning it again.</p>`
      }
      <h3>Career records</h3>
      <ul class="lines">
        ${line('Tournaments won', String(st.tournamentsWon))}
        ${line('Majors won', `${TOURNAMENTS.filter((t) => t.major && career.trophies[t.id]).length} of ${TOURNAMENTS.filter((t) => t.major).length}`)}
        ${line('Titles defended', String(st.titleDefences))}
        ${line('Seasons finished at number one', String(st.seasonsAtOne))}
        ${line('Best world ranking', `Number ${career.rankBest}`)}
        ${line('Most tournaments won in a season', String(Math.max(st.bestSeasonTitles, career.season.stats.titles)))}
        ${line('Most prize money in a season', formatMoney(Math.max(st.bestSeasonPrize, career.season.stats.prize)))}
        ${line('Prize money in total', formatMoney(st.prizeMoney))}
        ${line('Highest balance', formatMoney(st.highestBalance))}
        ${line('Longest run of games won', String(st.longestStreak))}
        ${line('Biggest winning hand', st.biggestHandTai ? `${st.biggestHandTai} tai` : '—')}
        ${line('Legends defeated', `${LEGENDS.filter((l) => legendBeaten(career, l)).length} of ${LEGENDS.length}`)}
        ${line('Seasons played', String(career.seasonsDone))}
        ${career.club ? line('Club takings in total', formatMoney(st.clubIncome)) : ''}
      </ul>
      <div class="btn-row"><button class="btn plain" data-act="back">Back</button></div>
    `,
      true,
    );
    panel.dataset.screen = 'hall';
    on(panel, '[data-act="back"]', () => ctx.showDashboard(slot));
  }

  /** A line for the dashboard about the club, when there is one. */
  const clubLine = (career: Career): string => (career.club && career.club.till > 0 ? `${esc(career.club.name)} has ${formatMoney(career.club.till)} in the till.` : '');

  return { showClub, showLegends, showHall, clubLine, seasonDays: SEASON.days };
}

// The Midnight Rail's station panels (Inner Circle, Lounge, Cosmetics + Vault, and honest placeholders for the stations still being fitted out).
import { RIVALS, MR_MODES, REGULAR, VAULT, DISCIPLINES, CHALLENGE_REWARD } from '../midnight/catalog.js';
import { WALL_PUZZLES } from '../midnight/wallPuzzles.js';
import { MR_PORTRAITS } from '../campaign/mrportraits.js';

const LABEL = { eight: '8-BALL', nine: '9-BALL', challenge: 'CHALLENGE', eightHard: '8-BALL HARD', nineHard: '9-BALL HARD' };
const OBJECTIVE = { rico: 'WIN WITH 2 LEGAL BANK POTS', selene: 'WIN WITH A VALIDATED SPIN POT', duke: 'WIN WITH A LEGAL COMBINATION', ivy: 'WIN WITH A LEGAL KICK POT', vincent: 'WIN WITH 2 DIFFERENT TRICK DISCIPLINES' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderPanel(kind, ms, sel = {}) {
  const sp = `<div class="mrp-sp"><b>${ms.d.balance}</b> STYLE POINTS<small>${ms.d.lifetimeSP} earned in all</small></div>`;
  if (kind === 'circle') {
    const i = sel.i ?? 0, r = RIVALS[i];
    const cards = RIVALS.map((x, k) => `<button class="mrp-card${k === i ? ' on' : ''}${ms.chapterOpen(k) ? '' : ' locked'}" data-act="rival" data-i="${k}"><img alt="" src="${MR_PORTRAITS[x.id]}"><b>${x.num} · ${x.short}</b><em>${ms.chapterOpen(k) ? x.specialty : 'LOCKED'}</em></button>`).join('');
    const modes = MR_MODES.map((m) => { const open = ms.available(i, m), done = !!(ms.d.done[r.id] || {})[m]; const need = m === 'eightHard' ? 'WIN 8-BALL FIRST' : m === 'nineHard' ? 'WIN 9-BALL FIRST' : ms.chapterOpen(i) ? '' : 'CLEAR THE PREVIOUS RIVAL'; return `<button class="mrp-mode${done ? ' done' : ''}" data-act="play" data-i="${i}" data-m="${m}" ${open ? '' : 'disabled'}>${LABEL[m]}${done ? ' ✓' : ''}<small>${open ? (m === 'challenge' ? OBJECTIVE[r.id] : 'FIRST TO ' + raceFor(r, m)) : need}</small></button>`; }).join('');
    return `<h2>THE INNER CIRCLE</h2><div class="mrp-cards">${cards}</div><div class="mrp-info"><b>${esc(r.name)}</b><span>${r.blurb}</span></div><div class="mrp-modes">${modes}</div>`;
  }
  if (kind === 'lounge') {
    const g = sel.game === '9ball' ? '9ball' : '8ball', pick = sel.i ?? 0;
    const opp = RIVALS.map((x, k) => `<button class="mrp-chip${k === pick ? ' on' : ''}" data-act="lopp" data-i="${k}" ${ms.chapterOpen(k) ? '' : 'disabled'}>${x.short}</button>`).join('');
    return `<h2>THE LOUNGE</h2><div class="mrp-game"><button class="${g === '8ball' ? 'on' : ''}" data-act="lgame" data-g="8ball">8-BALL</button><button class="${g === '9ball' ? 'on' : ''}" data-act="lgame" data-g="9ball">9-BALL</button></div><div class="mrp-chips">${opp}</div><button class="mrp-go" data-act="lplay" data-i="${pick}" data-g="${g}">PLAY MATCH · FIRST TO ${RIVALS[pick].race}</button><p class="mrp-note">Casual matches use the normal rules and earn Style Points for legal tricks, but do not clear chapters.</p>`;
  }
  if (kind === 'cosmetics') {
    const rows = REGULAR.map((c) => { const own = ms.d.owned.includes(c.id), eq = ms.d.equipped[c.cat] === c.id; const price = c.sp != null ? `${c.sp} SP` : 'CLEAR ' + (c.reward === 'all' ? 'THE CAMPAIGN' : RIVALS.find((r) => r.id === c.reward).short); const btn = own ? `<button data-act="equip" data-id="${c.id}" data-cat="${esc(c.cat)}">${eq ? 'EQUIPPED' : 'EQUIP'}</button>` : c.sp != null ? `<button data-act="buy" data-id="${c.id}" ${ms.d.balance >= c.sp ? '' : 'disabled'}>BUY</button>` : '<button disabled>EARN</button>'; return `<tr class="${own ? 'own' : ''}"><td>${esc(c.cat)}</td><td>${esc(c.name)}</td><td>${price}</td><td>${btn}</td></tr>`; }).join('');
    return `<h2>DRESSING STATION</h2>${sp}<div class="mrp-scroll"><table class="mrp-table">${rows}</table></div><p class="mrp-note">${ms.d.owned.length} / 30 owned · No real money: Style Points are earned in matches and on the Challenge Wall.</p>`;
  }
  if (kind === 'vault') {
    const rows = VAULT.map((v) => { const own = ms.d.vault.includes(v.id); return `<tr class="${own ? 'own' : ''}"><td>${own ? '★' : '☆'}</td><td>${esc(v.name)}<small>${esc(v.cat)}</small></td><td>${esc(v.rule)}</td></tr>`; }).join('');
    return `<h2>THE VAULT · ${ms.vaultCount} / 9</h2><div class="mrp-scroll"><table class="mrp-table">${rows}</table></div>`;
  }
  if (kind === 'challenges') {
    const NAME = { bank: 'BANK', spin: 'SPIN', combo: 'COMBO', kick: 'KICK', mixed: 'MASTER' };
    const rows = DISCIPLINES.map((d) => `<div class="mrp-wall-row"><b>${NAME[d] || d.toUpperCase()}</b>${[1, 2, 3, 4, 5].map((l) => { const p = WALL_PUZZLES.find((x) => x.disc === d && x.level === l), open = !!p && ms.challengeOpen(d, l), done = ms.challengeDone(d, l); return `<button class="mrp-chip${done ? ' on' : ''}" data-act="wall" data-d="${d}" data-l="${l}" ${open ? '' : 'disabled'} title="${p ? esc(p.name) : ''}">${done ? '★' : l}<small>${CHALLENGE_REWARD[l - 1]}</small></button>`; }).join('')}</div>`).join('');
    const total = Object.values(ms.d.challenges).filter(Boolean).length;
    return `<h2>THE CHALLENGE WALL · ${total} / 25</h2>${sp}<div class="mrp-wall">${rows}</div><p class="mrp-note">One shot at a time, as many tries as you like. Each puzzle pays Style Points the first time; level N opens when level N-1 is solved.</p>`;
  }
  if (kind === 'theater') {
    const clips = sel.clips || [];
    const when = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const rows = clips.map((c) => `<tr><td>${esc(c.title)}<small>${esc(c.sub)} · ${c.seconds.toFixed(1)}s</small></td><td>${when(c.at)}</td><td><button class="mrp-chip" data-act="clip" data-i="${c.i}">PLAY</button> <button class="mrp-chip" data-act="clipdel" data-i="${c.i}">✕</button></td></tr>`).join('');
    return `<h2>REPLAY THEATER · ${clips.length} / 50</h2>${clips.length ? `<div class="mrp-scroll"><table class="mrp-table">${rows}</table></div>` : '<p class="mrp-note">NO CLIPS YET. Every banked, combined, doubled or tripled pot you hit in a match is kept here automatically (Settings: Shot Replays decides what counts). The last 50 stay on this device.</p>'}`;
  }
  if (kind === 'lab') return `<h2>THE LABORATORY</h2><p class="mrp-note">The practice bench: the Grand Table is yours, every power is ready and unlimited, there is no opponent, no race and no XP. Rack, place the cue ball anywhere and try the shot on the chalkboard.</p><button class="mrp-go" data-act="lab">OPEN THE BENCH</button>`;
  const why = { challenges: 'The 25 Challenge Wall puzzles need engine-verified layouts, which are not built yet.', lab: 'The Laboratory ball editor is not built yet.', theater: 'The Replay Theater needs the saved-replay library, which is not built yet.' }[kind] || '';
  return `<h2>${kind.toUpperCase()}</h2><p class="mrp-note">NOT YET FITTED OUT. ${why}</p>${kind === 'challenges' ? `<p class="mrp-note">${DISCIPLINES.length} disciplines · 5 levels each · pays ${ms.d.balance ? '' : ''}10,750 Style Points in all.</p>` : ''}`;
}
export function raceFor(r, mode) { const hard = mode === 'eightHard' || mode === 'nineHard', nine = mode === 'nine' || mode === 'nineHard'; let n = r.race + (hard ? 1 : 0); if (nine) n = Math.max(2, n - 1); return n; }

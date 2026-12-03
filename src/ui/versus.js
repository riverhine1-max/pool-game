// The "versus" opening of a match: two halves of the screen slam together along a diagonal slash, a portrait (or a glossy ball with the player's
// initial) on each side, the full names underneath, a VS crest that bursts with a shockwave and sparks, and the race and venue on a brass bar.
// It is built from plain DOM and CSS animation (see `.vs` in style.css). Click or any of Space / Enter / Esc skips to the end of the intro.
import { ballArt, initial, fitText } from './faces.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function side(cls, f) {
  const art = f.img ? `<div class="vs-photo" style="background-image:url(${f.img})"></div>` : `<div class="vs-ball">${ballArt(initial(f.name), f.ball || 'eight')}</div>`;
  return `<div class="vs-half ${cls}"><div class="vs-art">${art}</div><div class="vs-shade"></div></div>`;
}
const tag = (cls, f) => `<div class="vs-tag ${cls}"><em>${esc(f.role)}</em><b class="vs-name">${esc(f.name)}</b></div>`;

/**
 * Start the intro. `left` / `right` = { name, role, img?, ball? }; `foot` = { big, small }; `fast` = a quick plain fade (reduced motion).
 * Returns { ready, out }: `ready` resolves when the intro has played (or was skipped) and the screen is fully covered, so the match can be
 * set up behind it; `out()` then parts the halves to reveal the match and resolves when they are gone.
 */
export function versusIntro({ left, right, foot, fast = false, onImpact = null }) {
  const root = document.createElement('div'); root.className = 'vs' + (fast ? ' fast' : ''); root.setAttribute('aria-hidden', 'true');
  let sparks = ''; for (let k = 0; k < 26; k++) { const a = (k / 26) * Math.PI * 2 + Math.random() * 0.2, d = 16 + Math.random() * 30; sparks += `<i style="--dx:${(Math.cos(a) * d).toFixed(1)}vh;--dy:${(Math.sin(a) * d).toFixed(1)}vh;--s:${(0.5 + Math.random() * 1.1).toFixed(2)}"></i>`; }
  root.innerHTML = side('vs-l', left) + side('vs-r', right) + '<div class="vs-slash"></div>' + tag('vs-tl', left) + tag('vs-tr', right)
    + `<div class="vs-mark"><i class="vs-ring"></i><i class="vs-ring r2"></i><span>VS</span></div><div class="vs-sparks">${sparks}</div>`
    + `<div class="vs-foot"><b>${esc(foot.big)}</b><span>${esc(foot.small)}</span></div><div class="vs-flash"></div><div class="vs-skip">CLICK TO SKIP</div>`;
  document.body.appendChild(root);
  requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll('.vs-name').forEach((n) => fitText(n, { minScale: 0.55, maxLines: 2 }))));
  const timers = [];
  if (onImpact && !fast) timers.push(setTimeout(onImpact, 560));
  let finish; const ready = new Promise((res) => { finish = res; timers.push(setTimeout(res, fast ? 900 : 3400)); });
  const skip = (e) => { if (e.type === 'keydown' && !['Space', 'Enter', 'Escape'].includes(e.code)) return; if (e.preventDefault) e.preventDefault(); finish(); };
  addEventListener('pointerdown', skip); addEventListener('keydown', skip);
  return {
    ready,
    out() {
      removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); timers.forEach(clearTimeout);
      root.classList.add('out');
      return new Promise((r) => setTimeout(() => { root.remove(); r(); }, fast ? 220 : 760));
    },
  };
}

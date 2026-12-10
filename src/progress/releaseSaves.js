// Retire the unlocked web playtest without deleting any player's existing saves.
// Players who actually played the preview are grandfathered; merely opening it
// created a max-level save but did not establish gameplay history.
const PREFIX = 'explodingpool.hosted-playtest.';
const MARK = 'explodingpool.release-migration.v1';
const KEYS = ['explodingpool.progress.v1','explodingpool.campaign.v1','explodingpool.daily.v1','explodingpool.save.v1'];
const parse = raw => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
const counts = p => ['matches','wins','losses','balls','trick','flawless'].map(k => Number(p?.stats?.[k]) || 0);
const wins = c => (Array.isArray(c?.done)?c.done:[]).flatMap(row => Object.values(row || {})).filter(Boolean).length;
const tries = c => (Array.isArray(c?.tries)?c.tries:[]).reduce((a,b)=>a+(Number(b)||0),0);
const days = d => Object.keys(d?.days || {}).length;
const active = (p,c,d,m) => counts(p).some(n=>n>0) || wins(c)>0 || tries(c)>0 || days(d)>0 || (m?.v===1 && Array.isArray(m.balls) && m.balls.length>=2);

export function migrateReleaseSaves(storage) {
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { return false; } }
  if (!storage) return false;
  try {
    if (storage.getItem(MARK)) return false;
    const raw = KEYS.map(k=>storage.getItem(k));
    // Honour the legacy progress key even if it was never rewritten under the new name.
    if (!raw[0]) raw[0] = storage.getItem('railclub.progress.v1');
    const prev = KEYS.map(k=>storage.getItem(PREFIX+k));
    const [p,c,d,m] = prev.map(parse), [np,nc,nd,nm] = raw.map(parse);
    if (active(p,c,d,m)) {
      const put = (i,value) => {
        if (raw[i] && !storage.getItem(MARK+'.backup.'+KEYS[i])) storage.setItem(MARK+'.backup.'+KEYS[i],raw[i]);
        storage.setItem(KEYS[i],typeof value==='string'?value:JSON.stringify(value));
      };
      // Copy a genuinely played preview as saved if no normal save exists or the preview has additional play.
      // Never replace a more advanced normal profile with an older testing snapshot.
      const old = counts(np), test = counts(p);
      const newer = test.some((n,i)=>n>old[i]) && test.every((n,i)=>n>=old[i]);
      const previewActivity = wins(c)>wins(nc) || tries(c)>tries(nc) || days(d)>days(nd) || !!(m && !nm);
      if (p && (!np || newer || (previewActivity && test.every((n,i)=>n>=old[i]) && (Number(p.xp)||0)>=(Number(np?.xp)||0)))) put(0,prev[0]);
      if (c?.v===2 && Array.isArray(c.done) && (!nc || nc.v===2)) {
        const modes=['eight','nine','challenge','eightHard','nineHard'];
        const done=c.done.map((row,i)=>Object.fromEntries(modes.map(mode=>[mode,!!(row?.[mode]||nc?.done?.[i]?.[mode])])));
        const merged={v:2,done,tries:done.map((_,i)=>Math.max(Number(c.tries?.[i])||0,Number(nc?.tries?.[i])||0)),epilogueSeen:!!(c.epilogueSeen||nc?.epilogueSeen),grandfathered:true};
        if (wins(c)>0 || tries(c)>0) put(1,merged);
      }
      // Keep the normal daily history if there is a conflict; add any missing test days.
      if (d && days(d)>0) {
        const latest=String(d.last||'')>String(nd?.last||'')?d:(nd||d);
        put(2,{...latest,days:{...d.days,...nd?.days},best:Math.max(Number(d.best)||0,Number(nd?.best)||0)});
      }
      if (m?.v===1 && Array.isArray(m.balls) && m.balls.length>=2 && (!nm || Number(m.savedAt)>Number(nm.savedAt))) put(3,prev[3]);
    }
    storage.setItem(MARK,'1');
    return true;
  } catch { return false; } // leave the original preview and any normal backup untouched
}

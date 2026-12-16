/* «Мафія» — правила (чистий рушій без мережі й інтерфейсу). Хост тримає стан g у себе й кожному надсилає view(g, i).
 * Ролі: citizen (мирний), mafia, don, sheriff (комісар), doctor (лікар), lover (коханка), maniac (маніяк).
 * Фази: night → morning → day (обговорення + голосування) → [revote] → [last] → night …  Кінець — matchOver. */
(function (root) {
  'use strict';
  const MIN_PLAYERS = 4, MAX_PLAYERS = 15;
  const ROLES = ['citizen', 'mafia', 'don', 'sheriff', 'doctor', 'lover', 'maniac'];
  const ROLE_NAME = { citizen: 'Мирний', mafia: 'Мафія', don: 'Дон', sheriff: 'Комісар', doctor: 'Лікар', lover: 'Коханка', maniac: 'Маніяк' };
  const ROLE_GEN = { citizen: 'мирного', mafia: 'мафію', don: 'дона', sheriff: 'комісара', doctor: 'лікаря', lover: 'коханку', maniac: 'маніяка' };
  const isMafia = r => r === 'mafia' || r === 'don';
  const NIGHT_ROLES = ['mafia', 'don', 'sheriff', 'doctor', 'lover', 'maniac'];
  const DEF_OPTS = { roles: null, dayMin: 3, nightSec: 60, showRoles: true, ai: true };
  const MORNING_MS = 9000, REVOTE_MS = 40000, LAST_MS = 25000;

  // скільки кого — погоджена таблиця (дон рахується серед мафії)
  function autoRoles(n) {
    const r = { mafia: 0, don: 0, sheriff: 1, doctor: 0, lover: 0, maniac: 0 };
    let maf;
    if (n <= 5) maf = 1; else if (n <= 8) maf = 2; else if (n <= 11) maf = 3; else if (n <= 13) maf = 4; else maf = n >= 15 ? 5 : 4;
    if (n >= 7) { r.don = 1; r.mafia = maf - 1; } else r.mafia = maf;
    if (n >= 7) r.doctor = 1;
    if (n >= 10) r.lover = 1;
    if (n >= 11) r.maniac = 1;
    return r;
  }
  // ручні кількості від хоста — підрізаємо, щоб гра була можлива: хоч 1 мафія, мафії менше половини, мирних ≥ 1
  function fitRoles(n, want) {
    const r = { ...autoRoles(n), ...(want || {}) };
    ROLES.forEach(k => { if (k !== 'citizen') r[k] = Math.max(0, Math.min(k === 'mafia' ? 7 : 1, Math.floor(+r[k] || 0))); });
    if (r.mafia + r.don < 1) r.mafia = 1;
    while (r.mafia + r.don > Math.ceil(n / 2) - 1 && r.mafia > (r.don ? 0 : 1)) r.mafia--;
    const special = () => r.mafia + r.don + r.sheriff + r.doctor + r.lover + r.maniac;
    ['maniac', 'lover', 'doctor', 'sheriff'].forEach(k => { if (special() > n - 1 && r[k]) r[k] = 0; });
    while (special() > n - 1 && r.mafia > 1) r.mafia--;
    r.citizen = n - special();
    return r;
  }

  function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function newMatch(players, opts, rng) {
    rng = rng || Math.random;
    const o = { ...DEF_OPTS, ...(opts || {}) };
    const n = players.length, cnt = fitRoles(n, o.roles);
    const deck = [];
    ROLES.forEach(k => { for (let j = 0; j < cnt[k]; j++) deck.push(k); });
    shuffle(deck, rng);
    const g = {
      id: Math.random().toString(36).slice(2, 10), opts: o, counts: cnt, day: 1, phase: 'night', seq: 0, feed: [],
      players: players.map((p, i) => ({ name: p.name, isBot: !!p.isBot, role: deck[i], alive: true, left: false, death: null })),
      night: { votes: {}, act: {}, check: {} }, dayVotes: {}, cands: null, revoted: false, exiled: -1, alibi: -1, lastHeal: -1,
      notes: {}, morning: null, hist: [], result: null,
    };
    log(g, { kind: 'start', n, counts: cnt });
    log(g, { kind: 'night', day: 1 });
    return g;
  }
  function log(g, e) { g.seq++; g.feed.push({ ...e, seq: g.seq }); if (g.feed.length > 300) g.feed = g.feed.slice(-300); }
  const alive = g => g.players.map((p, i) => i).filter(i => g.players[i].alive);
  const roleAlive = (g, r) => g.players.findIndex(p => p.alive && p.role === r);

  // ---------- що може гравець зараз ----------
  function canFor(g, i) {
    const p = g.players[i];
    if (!p || !p.alive || g.phase === 'matchOver') return {};
    const others = alive(g).filter(k => k !== i);
    if (g.phase === 'night') {
      const c = {};
      if (isMafia(p.role)) c.kill = others.filter(k => !isMafia(g.players[k].role));
      if (p.role === 'don') c.check = others.filter(k => !isMafia(g.players[k].role));
      if (p.role === 'sheriff') c.act = others;
      if (p.role === 'doctor') c.act = alive(g).filter(k => k !== g.lastHeal);
      if (p.role === 'lover' || p.role === 'maniac') c.act = others;
      return c;
    }
    if (g.phase === 'day' || g.phase === 'revote') {
      if (i === g.alibi) return {};
      const t = g.phase === 'revote' ? g.cands.filter(k => k !== i) : others.filter(k => k !== g.alibi);
      return { vote: t, skip: true };
    }
    if (g.phase === 'last' && i === g.exiled) return { last: true };
    return {};
  }
  // хто ще має щось зробити вночі (для раннього кінця ночі й ботів)
  function nightPending(g) {
    const out = [];
    alive(g).forEach(i => {
      const r = g.players[i].role, c = canFor(g, i);
      if (isMafia(r) && c.kill && c.kill.length && g.night.votes[i] == null) out.push(i);
      else if (r === 'don' && c.check && c.check.length && g.night.check[i] == null) out.push(i);
      else if (c.act && c.act.length && g.night.act[i] == null) out.push(i);
    });
    return out;
  }
  const dayVoters = g => alive(g).filter(i => i !== g.alibi && (g.phase !== 'revote' || canFor(g, i).vote));
  const allVoted = g => (g.phase === 'day' || g.phase === 'revote') && dayVoters(g).every(i => g.dayVotes[i] != null);

  function act(g, i, a) {
    if (!a || typeof a !== 'object') return 'Невідома дія';
    const c = canFor(g, i), t = +a.target;
    if (a.type === 'vote') {
      if (g.phase === 'night') {
        if (!c.kill) return 'Вночі голосує лише мафія';
        if (!c.kill.includes(t)) return 'Цього гравця обрати не можна';
        g.night.votes[i] = t; g.seq++; return null;
      }
      if (!c.vote) return g.phase === 'day' || g.phase === 'revote' ? (i === g.alibi ? 'У вас алібі — сьогодні ви не голосуєте' : 'Зараз голосувати не можна') : 'Зараз не голосують';
      if (t === -1 && c.skip) { g.dayVotes[i] = -1; g.seq++; return null; }
      if (!c.vote.includes(t)) return t === g.alibi ? 'У цього гравця алібі — за нього сьогодні не голосують' : 'За цього гравця голосувати не можна';
      g.dayVotes[i] = t; g.seq++; return null;
    }
    if (a.type === 'unvote') {
      if (g.phase === 'night') { if (g.night.votes[i] == null) return null; delete g.night.votes[i]; g.seq++; return null; }
      if (g.dayVotes[i] == null) return null;
      delete g.dayVotes[i]; g.seq++; return null;
    }
    if (a.type === 'check') {
      if (!c.check) return 'Перевіряє лише дон';
      if (!c.check.includes(t)) return 'Цього гравця перевірити не можна';
      g.night.check[i] = t; g.seq++; return null;
    }
    if (a.type === 'night') {
      if (!c.act) return 'Зараз у вас нема нічної дії';
      if (!c.act.includes(t)) return g.players[i].role === 'doctor' && t === g.lastHeal ? 'Одного й того самого не можна лікувати дві ночі поспіль' : 'Цього гравця обрати не можна';
      g.night.act[i] = t; g.seq++; return null;
    }
    if (a.type === 'cancel') {
      const box = a.what === 'check' ? g.night.check : g.night.act;
      if (g.phase !== 'night' || box[i] == null) return null;
      delete box[i]; g.seq++; return null;
    }
    return 'Невідома дія';
  }

  // ---------- кінець фази ----------
  function phaseMs(g) {
    if (g.phase === 'night') return g.opts.nightSec * 1000;
    if (g.phase === 'morning') return MORNING_MS;
    if (g.phase === 'day') return Math.round((+g.opts.dayMin || 3) * 60000);   // обговорення — спільне для всіх
    if (g.phase === 'revote') return REVOTE_MS;
    if (g.phase === 'last') return LAST_MS;
    return 0;
  }
  function tally(votes) {
    const n = {};
    Object.values(votes).forEach(t => { n[t] = (n[t] || 0) + 1; });
    return n;
  }
  function kill(g, i, how) {
    const p = g.players[i];
    if (!p || !p.alive) return;
    p.alive = false; p.death = { how, day: g.day };
  }
  function resolveNight(g) {
    const N = g.night, P = g.players;
    const lover = roleAlive(g, 'lover');
    const blocked = lover >= 0 && N.act[lover] != null ? N.act[lover] : -1;
    const ok = i => i !== blocked && P[i].alive;
    // мафія: більшість голосів (заблокований коханкою не рахується); нічия — не домовились, ніхто
    const mv = {};
    Object.entries(N.votes).forEach(([v, t]) => { if (ok(+v)) mv[v] = t; });
    const tl = tally(mv), best = Math.max(0, ...Object.values(tl));
    const top = Object.keys(tl).filter(k => tl[k] === best).map(Number);
    const victim = best > 0 && top.length === 1 ? top[0] : -1;
    const by = r => { const k = roleAlive(g, r); return k >= 0 && ok(k) && N.act[k] != null ? N.act[k] : -1; };
    const heal = by('doctor'), man = by('maniac');
    // перевірки: комісар дізнається «мафія / не мафія», дон — «комісар / ні»
    const sh = roleAlive(g, 'sheriff');
    if (sh >= 0 && ok(sh) && N.act[sh] != null) (g.notes[sh] = g.notes[sh] || []).push({ day: g.day, target: N.act[sh], res: isMafia(P[N.act[sh]].role) ? 'mafia' : 'town' });
    const don = roleAlive(g, 'don');
    if (don >= 0 && ok(don) && N.check[don] != null) (g.notes[don] = g.notes[don] || []).push({ day: g.day, target: N.check[don], res: P[N.check[don]].role === 'sheriff' ? 'sheriff' : 'no' });
    if (lover >= 0 && blocked >= 0) (g.notes[lover] = g.notes[lover] || []).push({ day: g.day, target: blocked, res: 'visit' });
    const hits = [victim, man].filter(k => k >= 0);
    const deaths = [...new Set(hits.filter(k => k !== heal))];
    deaths.forEach(k => kill(g, k, 'night'));
    const doc = roleAlive(g, 'doctor');
    if (doc >= 0 && heal >= 0 && hits.includes(heal)) (g.notes[doc] = g.notes[doc] || []).push({ day: g.day, target: heal, res: 'saved' });
    g.lastHeal = heal;
    g.alibi = blocked >= 0 && P[blocked].alive ? blocked : -1;
    g.morning = { day: g.day, deaths, saved: hits.includes(heal) && heal >= 0, missed: victim < 0 && Object.keys(mv).length > 0 };
    log(g, { kind: 'morning', day: g.day, deaths: deaths.map(k => ({ seat: k, role: g.opts.showRoles ? P[k].role : null })), saved: g.morning.saved, alibi: g.alibi });
    g.night = { votes: {}, act: {}, check: {} };
  }
  function checkWin(g) {
    const al = alive(g), P = g.players;
    const maf = al.filter(i => isMafia(P[i].role)).length, man = al.some(i => P[i].role === 'maniac');
    let w = null;
    if (!maf && !man) w = 'town';
    else if (man && al.length <= 2) w = 'maniac';
    else if (!man && al.length - maf <= 1) w = 'mafia';   // мафія виграє, коли проти неї лишився один (або жодного)
    else if (!maf && man && al.length <= 2) w = 'maniac';
    if (!w) return false;
    const team = r => w === 'town' ? !isMafia(r) && r !== 'maniac' : w === 'mafia' ? isMafia(r) : r === 'maniac';
    g.result = { winner: w, winners: P.map((p, i) => i).filter(i => team(P[i].role)) };
    g.phase = 'matchOver';
    log(g, { kind: 'end', winner: w });
    return true;
  }
  function startNight(g) {
    g.day++;
    g.phase = 'night'; g.dayVotes = {}; g.cands = null; g.revoted = false; g.exiled = -1; g.alibi = -1;
    g.night = { votes: {}, act: {}, check: {} };
    log(g, { kind: 'night', day: g.day });
  }
  function resolveDay(g) {
    const votes = { ...g.dayVotes }, tl = tally(votes), skip = tl[-1] || 0;
    delete tl[-1];
    const best = Math.max(0, ...Object.values(tl)), top = Object.keys(tl).filter(k => tl[k] === best).map(Number);
    g.hist.push({ day: g.day, round: g.phase, votes });
    if (best > 0 && best > skip && top.length === 1) {
      g.exiled = top[0];
      log(g, { kind: 'exile', seat: top[0], votes: best, day: g.day });
      g.phase = 'last'; g.dayVotes = {};
      return;
    }
    if (best > 0 && best >= skip && top.length > 1 && !g.revoted) {
      g.cands = top; g.revoted = true; g.dayVotes = {}; g.phase = 'revote';
      log(g, { kind: 'revote', cands: top });
      return;
    }
    log(g, { kind: 'noexile', day: g.day });
    startNight(g);
  }
  // хост кличе, коли вийшов час фази (або всі вже зробили своє)
  function endPhase(g) {
    if (g.phase === 'night') { resolveNight(g); if (!checkWin(g)) g.phase = 'morning'; return; }
    if (g.phase === 'morning') { g.phase = 'day'; g.dayVotes = {}; log(g, { kind: 'day', day: g.day }); return; }
    if (g.phase === 'day' || g.phase === 'revote') { resolveDay(g); return; }
    if (g.phase === 'last') {
      const k = g.exiled;
      kill(g, k, 'exile');
      log(g, { kind: 'exiled', seat: k, role: g.opts.showRoles ? g.players[k].role : null });
      const h = g.hist[g.hist.length - 1]; if (h) h.exiled = k;
      if (!checkWin(g)) startNight(g);
    }
  }
  // хоста кікнули / гравець вийшов назовсім
  function removePlayer(g, i) {
    const p = g.players[i];
    if (!p || !p.alive || g.phase === 'matchOver') return;
    p.left = true; kill(g, i, 'left');
    log(g, { kind: 'left', seat: i, role: g.opts.showRoles ? p.role : null });
    delete g.night.votes[i]; delete g.night.act[i]; delete g.night.check[i]; delete g.dayVotes[i];
    if (g.phase === 'last' && g.exiled === i) { checkWin(g) || startNight(g); return; }
    checkWin(g);
  }

  // ---------- що бачить гравець ----------
  function view(g, i) {
    const P = g.players, me = P[i], over = g.phase === 'matchOver';
    const myMaf = !!me && isMafia(me.role);
    const seeAll = over || (!!me && !me.alive);
    const v = {
      phase: g.phase, day: g.day, seq: g.seq, seat: i, opts: g.opts, counts: g.counts,
      players: P.map((p, k) => ({
        name: p.name, isBot: p.isBot, alive: p.alive, left: p.left, death: p.death,
        role: k === i || seeAll || (myMaf && isMafia(p.role)) || (!p.alive && g.opts.showRoles) ? p.role : null,
        ally: myMaf && isMafia(p.role) && k !== i,
      })),
      myRole: me ? me.role : null,
      can: me ? canFor(g, i) : {},
      votes: g.phase === 'night' ? (myMaf || seeAll ? { ...g.night.votes } : {}) : g.phase === 'last' && g.hist.length ? { ...g.hist[g.hist.length - 1].votes } : { ...g.dayVotes },
      myAct: g.phase === 'night' && me ? (g.night.act[i] != null ? g.night.act[i] : -1) : -1,
      myCheck: g.phase === 'night' && me ? (g.night.check[i] != null ? g.night.check[i] : -1) : -1,
      acted: g.phase === 'night' && seeAll ? { ...g.night.act } : null,
      notes: (g.notes[i] || []).slice(),
      cands: g.cands, exiled: g.exiled, alibi: g.alibi, lastHeal: me && me.role === 'doctor' ? g.lastHeal : -1,
      morning: g.morning, hist: g.hist, result: g.result,
      feed: g.feed.slice(-120), match: g.id,
    };
    return v;
  }

  const LiarLike = { MIN_PLAYERS, MAX_PLAYERS, ROLES, ROLE_NAME, ROLE_GEN, isMafia, NIGHT_ROLES, DEF_OPTS, autoRoles, fitRoles, newMatch, canFor, act, nightPending, allVoted, dayVoters, endPhase, phaseMs, removePlayer, view, checkWin, alive: g => alive(g) };
  if (typeof module !== 'undefined' && module.exports) module.exports = LiarLike;
  else root.MafiaEngine = LiarLike;
})(typeof window !== 'undefined' ? window : globalThis);

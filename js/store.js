// Estado de la app, persistencia local y cálculos.
import { seedState, seedCategories, seedRecurring, V1_MAP, SEED_VERSION, NEQUI_ITEMS, ANDREA_DIC, GAS_ITEM, AHIJADA_ITEM, DIC_POCKETS, DICIEMBRE_POCKET, FIXED_GROUPS, HOLD_POCKET } from './seed.js';
import { periodOf, todayISO, dueDateIn, daysBetween } from './dates.js';

const KEY = 'lukas.v1';
let state = null;
const listeners = new Set();

export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? migrate(JSON.parse(raw)) : seedState();
  } catch (e) {
    console.error(e);
    // Guarda los datos dañados aparte para poder recuperarlos, en vez de perderlos
    try { localStorage.setItem(`lukas.danado.${Date.now()}`, localStorage.getItem(KEY)); } catch {}
    state = seedState();
  }
  return state;
}

function migrate(s) {
  const base = seedState();
  s.settings = { ...base.settings, ...s.settings };
  for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
  // v1 → v2: categorías planas → grupos con detalle
  if ((s.version || 1) < 2) {
    for (const t of s.transactions) {
      const m = V1_MAP[t.category];
      if (m) { t.category = m[0]; t.item = m[1]; }
    }
    const oldRec = s.recurring || [];
    s.recurring = seedRecurring().map((r) => {
      const o = oldRec.find((x) => x.id === r.id);
      return o ? { ...r, amount: o.amount, account: o.account, day: o.day, active: o.active, note: o.note ?? r.note } : r;
    });
    s.categories = seedCategories();
    s.learned = {};
    s.version = 2;
  }
  // v2 → v3: NU es la principal; Nequi solo pateos, iCloud, HBO y colchón
  if (s.version < 3) {
    for (const r of s.recurring) {
      if (r.account === 'nequi' && !NEQUI_ITEMS.includes(r.id)) r.account = 'nu';
      if (r.id === 'r_internet' && r.name === 'Internet') r.name = 'Internet (Movistar hogar)';
    }
    const roles = { nu: base.accounts[0].role, nequi: base.accounts[1].role, bancolombia: base.accounts[2].role };
    for (const a of s.accounts) if (roles[a.id]) a.role = roles[a.id];
    const inet = s.categories.find((c) => c.id === 'hogar')?.items?.find((i) => i.id === 'internet');
    if (inet && !inet.keywords.includes('movistar')) inet.keywords.push('movistar', 'movistar hogar');
    s.version = 3;
  }
  // v3 → v4: diciembre 2026 trae un pago puntual a Andrea
  if (s.version < 4) {
    if (!s.recurring.some((r) => r.id === 'r_andrea_2026_12')) s.recurring.push(ANDREA_DIC());
    s.version = 4;
  }
  // v4 → v5: ahijada, "Gasolina y transporte" (absorbe taxi/Uber) y bolsillos de diciembre
  if (s.version < 5) {
    const tr = s.categories.find((c) => c.id === 'transporte');
    if (tr) {
      const gi = tr.items.findIndex((i) => i.id === 'gasolina');
      const old = tr.items[gi];
      const neu = GAS_ITEM();
      if (old?.cap && old.cap !== 180000) neu.cap = old.cap; // respeta un tope que hayas cambiado
      if (gi >= 0) tr.items[gi] = neu; else tr.items.unshift(neu);
      tr.items = tr.items.filter((i) => i.id !== 'taxi');
      for (const t of s.transactions) if (t.category === 'transporte' && t.item === 'taxi') t.item = 'gasolina';
    }
    const fam = s.categories.find((c) => c.id === 'familia');
    if (fam && !fam.items.some((i) => i.id === 'ahijada')) fam.items.splice(1, 0, AHIJADA_ITEM());
    for (const pk of DIC_POCKETS()) if (!s.pockets.some((x) => x.id === pk.id)) s.pockets.push(pk);
    const nav = s.pockets.find((x) => x.id === 'p_navidad');
    if (nav) nav.note = 'Regalos (incluye el de tu ahijada)';
    s.planTemplate = s.planTemplate || { arqUSD: 0, pockets: {} };
    s.planTemplate.pockets = { ...s.planTemplate.pockets, p_standby: 0, p_medellin: 500000, p_navidad: 400000, p_frias: 500000, p_cumple: 300000 };
    if (s.settings.disponible === 550000) s.settings.disponible = 400000;
    for (const w of Object.keys(s.learned || {})) if (s.learned[w] === 'transporte/taxi') s.learned[w] = 'transporte/gasolina';
    s.version = 5;
  }
  // v5 → v6: 4 sobres. Lo fijo absorbe los "topes", sale la lavada, Diciembre junta 4 bolsillos, Lia
  if (s.version < 6) {
    for (const c of s.categories) if (FIXED_GROUPS.includes(c.id) && c.block === 'gastos') c.block = 'comp';
    const tr = s.categories.find((c) => c.id === 'transporte');
    if (tr) tr.items = tr.items.filter((i) => i.id !== 'lavada');
    for (const t of s.transactions) if (t.category === 'transporte' && t.item === 'lavada') t.item = 'gasolina';
    const ahi = s.categories.find((c) => c.id === 'familia')?.items?.find((i) => i.id === 'ahijada');
    if (ahi) { ahi.name = 'Lia'; if (!ahi.keywords.includes('lia')) ahi.keywords.unshift('lia'); }
    const pl = s.pockets.find((x) => x.id === 'p_ahijada');
    if (pl) pl.name = 'Lia';
    if (!s.pockets.some((x) => x.id === 'p_diciembre')) s.pockets.push(DICIEMBRE_POCKET());
    const today = new Date().toISOString().slice(0, 10);
    for (const id of ['p_medellin', 'p_navidad', 'p_frias', 'p_cumple']) {
      const old = s.pockets.find((x) => x.id === id);
      if (!old || old.archived) continue;
      // lo que ya hubiera apartado pasa a Diciembre
      let bal = 0;
      for (const t of s.transactions) {
        if (t.type === 'alloc') { if (t.pocket === id) bal += t.amount; if (t.fromPocket === id) bal -= t.amount; }
        if (t.type === 'expense' && t.pocket === id) bal -= t.amount;
      }
      if (bal > 0) s.transactions.push({ id: `tx_v6_${id}`, type: 'alloc', pocket: 'p_diciembre', fromPocket: id, amount: bal, date: today, createdAt: Date.now(), note: 'Se juntó en Diciembre' });
      old.archived = true;
    }
    s.planTemplate = s.planTemplate || { arqUSD: 0, pockets: {} };
    const tp = { ...s.planTemplate.pockets };
    for (const id of ['p_medellin', 'p_navidad', 'p_frias', 'p_cumple', 'p_diciembre']) delete tp[id];
    s.planTemplate.pockets = { ...tp, p_standby: 0, p_mudanza: 1000000 };
    s.version = 6;
  }
  if (s.version < 7) {
    const sb = s.pockets.find((x) => x.id === 'p_standby');
    if (sb && !sb.archived) {
      let bal = 0;
      for (const t of s.transactions) {
        if (t.type === 'alloc') { if (t.pocket === 'p_standby') bal += t.amount; if (t.fromPocket === 'p_standby') bal -= t.amount; }
        if (t.type === 'expense' && t.pocket === 'p_standby') bal -= t.amount;
      }
      if (bal > 0) s.transactions.push({ id: 'tx_v7_standby', type: 'alloc', pocket: null, fromPocket: 'p_standby', amount: bal, date: new Date().toISOString().slice(0, 10), createdAt: Date.now(), note: 'Stand-by cerrado' });
      sb.archived = true;
    }
    if (s.planTemplate?.pockets) delete s.planTemplate.pockets.p_standby;
    s.version = 7;
  }
  // v7 → v8: Hold de $500.000 y la mudanza con $1.000.000 este mes (diciembre 2026)
  if (s.version < 8) {
    if (!s.pockets.some((x) => x.id === 'p_hold')) s.pockets.push(HOLD_POCKET());
    const today = new Date().toISOString().slice(0, 10);
    const bal = (pid) => s.transactions.reduce((b, t) => {
      if (t.type === 'alloc') { if (t.pocket === pid) b += t.amount; if (t.fromPocket === pid) b -= t.amount; }
      if (t.type === 'expense' && t.pocket === pid) b -= t.amount;
      return b;
    }, 0);
    const move = (from, to, amount, note) => { if (amount > 0) s.transactions.push({ id: `tx_v8_${from}_${to}`, type: 'alloc', pocket: to, fromPocket: from, amount, date: today, createdAt: Date.now(), note }); };
    const plan = s.plans?.['2026-12'];
    if (plan) {
      // Reparto ya guardado: mudanza con lo de este mes en $1.000.000 (no $1.500.000) y $500.000 de Diciembre al Hold
      const putMud = s.transactions.filter((t) => t.type === 'alloc' && t.pocket === 'p_mudanza' && !t.fromPocket && t.note === 'Reparto del pago' && t.date >= '2026-12-01').reduce((a, t) => a + t.amount, 0);
      if (putMud > 1000000) move('p_mudanza', 'p_diciembre', putMud - 1000000, 'Este mes a la mudanza solo $1.000.000');
      if (plan.pockets) plan.pockets.p_mudanza = Math.min(plan.pockets.p_mudanza || 1000000, 1000000);
      if (bal('p_hold') === 0 && bal('p_diciembre') >= 500000) move('p_diciembre', 'p_hold', 500000, 'Hold: por si acaso');
      if (plan.pockets) plan.pockets.p_hold = 500000;
    }
    s.planTemplate = s.planTemplate || { arqUSD: 0, pockets: {} };
    s.planTemplate.pockets = { ...s.planTemplate.pockets, p_mudanza: 1000000, p_hold: s.plans?.['2026-12'] ? 0 : 500000 };
    // Ya pagados: Spotify, Andrea y gimnasio (si no estaban marcados este mes)
    const dicStart = '2026-12-01', dicEnd = '2026-12-30';
    for (const rid of ['r_spotify', 'r_andrea_2026_12', 'r_gym']) {
      const r = s.recurring.find((x) => x.id === rid);
      const paid = s.transactions.some((t) => t.recurring === rid && t.date >= dicStart && t.date <= dicEnd);
      if (r && !paid && today >= dicStart && today <= dicEnd) s.transactions.push({ id: `tx_v8_${rid}`, type: 'expense', amount: r.amount, account: r.account, category: r.category, item: r.item, recurring: rid, note: r.name, date: today, createdAt: Date.now(), closes: true });
    }
    s.version = SEED_VERSION;
  }
  return s;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error('No se pudo guardar', e);
  }
  listeners.forEach((fn) => fn(state));
}

export const S = () => state;
export const onChange = (fn) => listeners.add(fn);

export function replaceState(next) {
  state = migrate(next);
  save();
}

export function resetAll() {
  localStorage.removeItem(KEY);
  state = seedState();
  save();
}

export function exportJSON() {
  return JSON.stringify({ app: 'lukas', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

// ---------- Búsquedas ----------
export const account = (id) => state.accounts.find((a) => a.id === id);
export const category = (id) => state.categories.find((c) => c.id === id);
export const pocket = (id) => state.pockets.find((p) => p.id === id);
export const recurringItem = (id) => state.recurring.find((r) => r.id === id);
export const item = (catId, itemId) => category(catId)?.items?.find((i) => i.id === itemId);
// Todos los detalles con su grupo: [{ cat, item }]
export const allItems = () => state.categories.flatMap((c) => (c.items || []).map((i) => ({ cat: c, item: i })));
// Nombre para mostrar de un movimiento: "Gasolina" o el grupo si no tiene detalle
export const labelOf = (t) => item(t.category, t.item)?.name || category(t.category)?.name || '';
export const emojiOf = (t) => item(t.category, t.item)?.emoji || category(t.category)?.emoji || '';
export const activeAccounts = () => state.accounts.filter((a) => !a.hidden).sort((a, b) => (a.order || 0) - (b.order || 0));

// ---------- Movimientos ----------
// Tipos: expense, income, transfer, alloc (mover plata a/desde un bolsillo virtual)
export function addTx(tx) {
  const t = { id: uid('tx'), date: todayISO(), createdAt: Date.now(), ...tx };
  // Gastos de un detalle con bolsillo propio (ej. Ahijada) salen de ese bolsillo
  if (t.type === 'expense' && !t.pocket && t.item) {
    const linked = state.pockets.find((p) => !p.archived && (p.linkItem === t.item || (p.linkItems || []).includes(t.item)) && (!p.deadline || t.date <= p.deadline));
    if (linked) t.pocket = linked.id;
  }
  state.transactions.push(t);
  learnFrom(t);
  save();
  return t;
}
export function updateTx(id, patch) {
  const t = state.transactions.find((x) => x.id === id);
  if (t) Object.assign(t, patch);
  if (t) learnFrom(t);
  save();
  return t;
}
export function deleteTx(id) {
  state.transactions = state.transactions.filter((x) => x.id !== id && x.parentId !== id);
  save();
}

const STOP = new Set(['para', 'pero', 'como', 'esta', 'este', 'esto', 'unos', 'unas', 'gaste', 'pague', 'compre', 'lucas', 'pesos', 'desde', 'hasta', 'otro', 'otra', 'cuenta', 'nequi', 'bancolombia']);
function learnFrom(t) {
  if (!['expense', 'income'].includes(t.type) || !t.category || !t.note || t.recurring) return;
  const words = t.note.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w));
  for (const w of words) state.learned[w] = `${t.category}/${t.item || ''}`;
}

// ---------- Tasa ----------
export function usdRate() {
  // Última tasa real que te dio Deel
  const withRate = state.transactions.filter((t) => t.rate).sort((a, b) => (a.date < b.date ? 1 : -1));
  return withRate[0]?.rate || state.settings.fallbackRate;
}
export const toCOP = (amount, currency) => (currency === 'USD' ? amount * usdRate() : amount);

// ---------- Saldos ----------
export function balance(accId) {
  const a = account(accId);
  let b = Number(a?.initial) || 0;
  for (const t of state.transactions) {
    if (t.historic) continue;
    if (t.type === 'income' && t.account === accId) b += t.amount;
    if (t.type === 'expense' && t.account === accId) b -= t.amount;
    if (t.type === 'transfer') {
      if (t.account === accId) b -= t.amount;
      if (t.toAccount === accId) b += t.toAmount ?? t.amount;
    }
  }
  return b;
}

export function netWorthCOP() {
  return activeAccounts().reduce((s, a) => s + toCOP(balance(a.id), a.currency), 0);
}

export function pocketBalance(pid) {
  let b = 0;
  for (const t of state.transactions) {
    if (t.type === 'alloc') {
      if (t.pocket === pid) b += t.amount;
      if (t.fromPocket === pid) b -= t.amount;
    }
    if (t.type === 'expense' && t.pocket === pid) b -= t.amount;
  }
  return b;
}

// Plata de la cuenta que no está en ningún bolsillo
export function freeInAccount(accId) {
  const inPockets = state.pockets.filter((p) => p.account === accId && !p.archived).reduce((s, p) => s + pocketBalance(p.id), 0);
  return balance(accId) - inPockets;
}

// ---------- Periodo ----------
export const txInPeriod = (p) => state.transactions.filter((t) => t.date >= p.start && t.date <= p.end);

export function blockOf(t) {
  if (t.type !== 'expense') return null;
  return category(t.category)?.block || 'gastos';
}

export function spentByCategory(p) {
  const out = {};
  for (const t of txInPeriod(p)) {
    if (t.type !== 'expense' || t.adjust) continue;
    out[t.category] = (out[t.category] || 0) + toCOP(t.amount, account(t.account)?.currency);
  }
  return out;
}

// Compromisos que aplican a un periodo: los de cada mes + los de "solo este mes"
export const appliesTo = (r, p = currentPeriod()) => r.active && (!r.once || r.once === p.key);
export const isPastOnce = (r) => r.once && r.once < currentPeriod().key;
export function commitmentsTotal() {
  return state.recurring.filter((r) => appliesTo(r)).reduce((s, r) => s + r.amount, 0);
}
// Compromisos cuyo grupo pertenece a un bloque (p. ej. los pateos viven en Transporte → Gastos)
export function recurringInBlock(block) {
  return state.recurring.filter((r) => appliesTo(r) && (category(r.category)?.block || 'comp') === block).reduce((s, r) => s + r.amount, 0);
}
export function commitmentsFor(accId) {
  return state.recurring.filter((r) => appliesTo(r) && r.account === accId).reduce((s, r) => s + r.amount, 0);
}
export function capsTotal(block = null) {
  return allItems().filter(({ cat, item }) => item.cap && cat.block !== 'ingreso' && (!block || cat.block === block)).reduce((s, { item }) => s + item.cap, 0);
}
export function spentByItem(p) {
  const out = {};
  for (const t of txInPeriod(p)) {
    if (t.type !== 'expense' || t.adjust || t.pocket) continue; // lo que sale de un bolsillo no gasta topes
    const k = `${t.category}/${t.item || ''}`;
    out[k] = (out[k] || 0) + toCOP(t.amount, account(t.account)?.currency);
  }
  return out;
}
// Resumen por grupo con su detalle (para el presupuesto)
export function groupSummary(p) {
  const byItem = spentByItem(p);
  const cl = checklist(p);
  return state.categories.filter((c) => c.block !== 'ingreso').map((c) => {
    const recs = cl.filter((r) => r.category === c.id);
    const items = (c.items || []).map((i) => ({
      ...i,
      spent: byItem[`${c.id}/${i.id}`] || 0,
      recs: recs.filter((r) => r.item === i.id),
    }));
    const loose = byItem[`${c.id}/`] || 0;
    const spent = items.reduce((s, i) => s + i.spent, 0) + loose;
    const budget = recs.reduce((s, r) => s + r.amount, 0) + items.reduce((s, i) => s + (i.cap || 0), 0);
    return { ...c, items, recs, spent, budget, loose };
  });
}

// Estado del checklist de compromisos en un periodo
export function checklist(p) {
  const txs = txInPeriod(p).filter((t) => t.recurring);
  const t0 = todayISO();
  return state.recurring
    .filter((r) => appliesTo(r, p))
    .map((r) => {
      const paidTx = txs.filter((t) => t.recurring === r.id);
      const paid = paidTx.reduce((s, t) => s + t.amount, 0);
      const done = paidTx.some((t) => t.closes) || paid >= r.amount;
      const due = dueDateIn(p, r.day);
      let status = done ? 'done' : 'pending';
      if (!done && due) {
        const d = daysBetween(t0, due);
        if (d < 0) status = 'late';
        else if (d === 0) status = 'today';
        else if (d <= 3) status = 'soon';
      }
      return { ...r, paid, done, due, status, txs: paidTx };
    })
    .sort((a, b) => {
      const rank = { late: 0, today: 1, soon: 2, pending: 3, done: 4 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return (a.due || '9999') < (b.due || '9999') ? -1 : 1;
    });
}

// Resumen por bloques del periodo
export function blockSummary(p) {
  const spent = { comp: 0, gastos: 0, disp: 0, ahorro: 0 };
  for (const t of txInPeriod(p)) {
    // Lo que sale de un bolsillo (Diciembre, Lia…) no cuenta contra Lo fijo ni el Día a día
    if (t.type === 'expense' && !t.adjust && !t.pocket) {
      const b = blockOf(t);
      if (spent[b] !== undefined) spent[b] += toCOP(t.amount, account(t.account)?.currency);
    }
    // Ahorro y bolsillos: plata apartada (desde la plata libre) y dólares a ARQ
    if (t.type === 'alloc' && t.pocket && !t.fromPocket && !t.initial) spent.ahorro += t.amount;
    if (t.type === 'income' && t.account === 'arq') spent.ahorro += t.amount * (t.rate || usdRate());
  }
  const plan = state.plans[p.key];
  const ahorroPlan = plan ? Object.values(plan.pockets || {}).reduce((s, v) => s + (v || 0), 0) + (plan.arqUSD || 0) * usdRate() : 0;
  return {
    comp: { spent: spent.comp, budget: recurringInBlock('comp') + capsTotal('comp') },
    gastos: { spent: spent.gastos, budget: capsTotal('gastos') + recurringInBlock('gastos') },
    disp: { spent: spent.disp, budget: state.settings.disponible },
    ahorro: { spent: spent.ahorro, budget: ahorroPlan || spent.ahorro || 1 },
  };
}

export function incomeInPeriod(p) {
  return txInPeriod(p)
    .filter((t) => t.type === 'income' && category(t.category)?.id === 'sueldo')
    .reduce((s, t) => s + (account(t.account)?.currency === 'USD' ? t.amount * (t.rate || usdRate()) : t.amount), 0);
}

export function paydayDone(p) {
  return txInPeriod(p).some((t) => t.type === 'income' && t.category === 'sueldo');
}

export const currentPeriod = () => periodOf(todayISO());
export const absorberPocket = (p = currentPeriod()) => state.pockets.find((x) => !x.archived && x.absorbsPeriod === p.key) || state.pockets.find((x) => x.main && !x.archived);

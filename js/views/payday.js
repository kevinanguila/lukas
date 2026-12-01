// Día de pago: ¡Yaca! Registra lo de Deel, calcula tasa y spread, mueve sobrantes y arma el reparto.
import * as st from '../store.js';
import { nav } from '../nav.js';
import { fmt, fmtShort, formatInput, inputToNumber } from '../money.js';
import { todayISO, periodLabel, prevPeriod, fmtDate } from '../dates.js';
import { esc, sheet, $, $$, toast, bindAmountInputs, icon } from '../ui.js';
import { phrase } from '../lukas.js';
import { fetchTRM } from '../trm.js';

export function openPayday(opts = {}) {
  const S = st.S();
  const p = st.currentPeriod();
  if (st.paydayDone(p)) return openGiro();

  const tpl = S.planTemplate;
  const data = {
    date: opts.date || (todayISO() < p.start ? p.start : todayISO() > p.end ? p.end : todayISO()),
    recv: 'nu', // cuenta a la que llegaron los pesos
    keep: 0, // lo que se queda en esa cuenta (si no es NU)
    usd: S.settings.monthlyUSD,
    arqUSD: tpl.arqUSD || 0,
    arqGot: tpl.arqUSD ? Math.max(0, tpl.arqUSD - 3) : 0,
    fee: S.settings.deelFeeUSD ?? 22.56, // comisión de Deel en USD
    cop: 0,
    trm: null,
    leftovers: {},
    giro: 0,
    pockets: { ...tpl.pockets, ...Object.fromEntries(S.pockets.filter((x) => !x.archived && x.monthly && (!x.startPeriod || p.key >= x.startPeriod)).map((x) => [x.id, x.monthly])) },
  };
  if (data.date > todayISO()) data.date = todayISO();
  let step = 1;
  const s = sheet('', { tall: true });

  const dispNU = () => ((S.settings.disponibleAccount || 'nu') === 'nu' ? S.settings.disponible : 0);
  // Giro a Nequi: lo que falte para volver al colchón (o compromisos + Día a día si el Día a día vive en Nequi)
  const nequiNeed = () => (dispNU() ? Math.max(0, (S.settings.nequiTarget || 0) - Math.max(0, st.balance('nequi'))) : st.commitmentsFor('nequi') + S.settings.disponible);
  const capsNU = () => st.allItems().filter(({ cat, item }) => cat.block !== 'ingreso' && item.cap && (item.account || 'nu') === 'nu').reduce((a, { item }) => a + item.cap, 0);
  const main = () => st.absorberPocket(p);
  // Solo los bolsillos que aplican este mes: la meta principal, los de aporte mensual ya vigente y los que tengan monto en la plantilla
  const others = () => S.pockets.filter((x) => x.id !== main()?.id && !x.archived && x.account === 'nu'
    && (x.main || (x.monthly && (!x.startPeriod || p.key >= x.startPeriod)) || (tpl.pockets?.[x.id] > 0) || (data.pockets[x.id] > 0)))
    .sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
  const compNU = () => st.commitmentsFor('nu');
  const recvName = () => st.account(data.recv)?.name || 'NU';
  const keep = () => (data.recv === 'nu' ? 0 : data.keep);
  const absorber = () => data.cop - data.giro - keep() - capsNU() - compNU() - dispNU() - Object.entries(data.pockets).reduce((a, [pid, v]) => a + (st.pocket(pid) && !st.pocket(pid).archived && pid !== main()?.id ? v : 0), 0);

  // Sobrantes del periodo anterior: bolsillos que se renuevan cada mes
  const prev = prevPeriod(p);
  const leftovers = S.pockets.filter((x) => x.periodic && !x.archived && st.pocketBalance(x.id) > 0).map((x) => ({ x, v: st.pocketBalance(x.id) }));
  leftovers.forEach(({ x, v }) => (data.leftovers[x.id] = true));

  const stepsBar = (n) => `<div class="steps">${[1, 2, 3].map((i) => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;

  const draw = () => {
    if (step === 1) {
      const toNU = data.usd - data.arqUSD;
      const rate = data.cop && toNU ? data.cop / toNU : 0;
      const lost = data.trm && rate ? toNU * data.trm - data.cop : 0;
      s.set(`
        <div class="sheet-head"><button class="btn btn-ghost btn-sm" data-close>Cerrar</button><strong>${periodLabel(p)}</strong><span style="width:70px"></span></div>
        ${stepsBar(1)}
        <h1>${esc(phrase('payday'))}</h1>
        <p class="muted" style="margin:6px 4px 16px">Cuéntame qué llegó de Deel. Tu pago de ${periodLabel(p).toLowerCase()} cae el ${fmtDate(p.start, { weekday: true })}.</p>
        <div class="field"><label>Te pagaron (USD)</label><input inputmode="decimal" data-amount="USD" id="usd" value="${formatInput(String(data.usd), 'USD')}"/></div>
        <div class="field-row mt8">
          <div class="field"><label>A ARQ (USD)</label><input inputmode="decimal" data-amount="USD" id="arq" value="${data.arqUSD ? formatInput(String(data.arqUSD).replace('.', ','), 'USD') : ''}" placeholder="0"/></div>
          <div class="field"><label>En pesos (USD)</label><input disabled value="${formatInput(String(toNU).replace('.', ','), 'USD')}" id="tonu"/></div>
        </div>
        <div class="field mt8"><label>¿A qué cuenta llegaron los pesos?</label><select id="recv">${st.activeAccounts().filter((a) => a.currency === 'COP').map((a) => `<option value="${a.id}" ${a.id === data.recv ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
        <p class="tiny muted ${data.recv === 'bancolombia' ? '' : 'hidden'}" id="bcwarn" style="margin:6px 8px 0;color:#b34a00">Ojo: Bancolombia ya no es exenta. Pasar la plata a NU te cobra ~4x1000. Si llegó a NU, cámbialo aquí.</p>
        <div class="field mt8"><label>Lo que llegó en pesos (COP)</label><input inputmode="numeric" data-amount="COP" id="cop" value="${data.cop ? formatInput(String(data.cop)) : ''}" placeholder="Ej: 5.000.000"/></div>
        <div class="field mt8 ${data.arqUSD ? '' : 'hidden'}" id="arqgotwrap"><label>Lo que llegó a ARQ (USD, después de comisión)</label><input inputmode="decimal" data-amount="USD" id="arqgot" value="${data.arqGot ? formatInput(String(data.arqGot).replace('.', ','), 'USD') : ''}"/></div>
        <div class="field mt8"><label>Comisión de Deel (USD)</label><input inputmode="decimal" data-amount="USD" id="fee" value="${formatInput(String(data.fee).replace('.', ','), 'USD')}"/><div class="tiny muted">Al pasar 1.630 USD te cobran 22,56 (~1,4 %)</div></div>
        <div class="field-row mt8">
          <div class="field"><label>Fecha</label><input type="date" id="date" value="${data.date}"/></div>
          <div class="field"><label>TRM del día</label><div class="row" style="gap:6px"><input inputmode="decimal" id="trm" value="${data.trm ? formatInput(String(data.trm).replace('.', ','), 'USD') : ''}" placeholder="Buscando…" data-amount="USD"/><button class="muted" id="retrm" aria-label="Buscar TRM">${icon('refresh', 18)}</button></div></div>
        </div>
        <article class="card mt12" style="padding:16px 20px">
          <div class="row between small"><span class="muted">Tasa que te dio Deel</span><strong class="num" id="rate">${rate ? fmt(rate) : '—'}</strong></div>
          <div class="row between small mt8"><span class="muted">Comisión de Deel</span><strong class="num" id="feeinfo">${fmt(data.fee, 'USD')}${data.trm ? ` · ${fmt(data.fee * data.trm)}` : ''}</strong></div>
          <div class="row between small mt8"><span class="muted">Spread (tasa peor que la TRM)</span><strong class="num" id="spreadinfo">${lost > 0 && data.trm ? fmt(Math.max(0, lost - data.fee * data.trm)) : '—'}</strong></div>
          <div class="row between small mt8"><span class="muted">Total que se quedó Deel</span><strong class="num" id="lost">${lost > 0 ? `${fmt(lost)} · ${((lost / (toNU * data.trm)) * 100).toFixed(1)} %` : '—'}</strong></div>
        </article>
        <button class="btn btn-primary btn-block mt16" id="next">Seguir</button>`);
      bindAmountInputs(s.el);
      const recalc = () => {
        data.usd = inputToNumber($('#usd', s.el).value, 'USD');
        data.arqUSD = inputToNumber($('#arq', s.el).value, 'USD');
        data.cop = inputToNumber($('#cop', s.el).value);
        data.arqGot = inputToNumber($('#arqgot', s.el).value, 'USD');
        data.trm = inputToNumber($('#trm', s.el).value, 'USD') || null;
        data.fee = inputToNumber($('#fee', s.el).value, 'USD');
        data.date = $('#date', s.el).value || todayISO();
        data.recv = $('#recv', s.el).value;
        $('#bcwarn', s.el)?.classList.toggle('hidden', data.recv !== 'bancolombia');
        const toNU2 = data.usd - data.arqUSD;
        $('#tonu', s.el).value = formatInput(String(toNU2).replace('.', ','), 'USD');
        $('#arqgotwrap', s.el).classList.toggle('hidden', !data.arqUSD);
        const r = data.cop && toNU2 ? data.cop / toNU2 : 0;
        $('#rate', s.el).textContent = r ? fmt(r) : '—';
        const l = data.trm && r ? toNU2 * data.trm - data.cop : 0;
        $('#feeinfo', s.el).textContent = `${fmt(data.fee, 'USD')}${data.trm ? ` · ${fmt(data.fee * data.trm)}` : ''}`;
        $('#spreadinfo', s.el).textContent = l > 0 && data.trm ? fmt(Math.max(0, l - data.fee * data.trm)) : '—';
        $('#lost', s.el).textContent = l > 0 ? `${fmt(l)} · ${((l / (toNU2 * data.trm)) * 100).toFixed(1)} %` : '—';
      };
      $$('input', s.el).forEach((i) => i.addEventListener('input', recalc));
      $('#date', s.el).addEventListener('change', () => { recalc(); loadTRM(); });
      $('#recv', s.el).addEventListener('change', recalc);
      $('#arq', s.el).addEventListener('change', () => { if (data.arqUSD && !data.arqGot) { data.arqGot = Math.max(0, data.arqUSD - 3); $('#arqgot', s.el).value = formatInput(String(data.arqGot).replace('.', ','), 'USD'); } });
      const loadTRM = async () => {
        const inp = $('#trm', s.el);
        inp.placeholder = 'Buscando…';
        const v = await fetchTRM(data.date);
        if (v && document.body.contains(inp)) { data.trm = v; inp.value = formatInput(String(v.toFixed(2)).replace('.', ','), 'USD'); recalc(); }
        else if (document.body.contains(inp)) inp.placeholder = 'Escríbela';
      };
      $('#retrm', s.el).addEventListener('click', loadTRM);
      if (!data.trm) loadTRM();
      $('#next', s.el).addEventListener('click', () => {
        recalc();
        if (!data.cop && data.usd - data.arqUSD > 0) { toast('Escribe cuánto llegó en pesos.'); return; }
        if (!data.giro) data.giro = nequiNeed();
        step = leftovers.length ? 2 : 3;
        draw();
      });
    }

    if (step === 2) {
      const m = main();
      s.set(`
        <div class="sheet-head"><button class="btn btn-ghost btn-sm" data-back>${icon('back', 18)} Atrás</button><strong>Sobrantes</strong><span style="width:70px"></span></div>
        ${stepsBar(2)}
        <h1>Lo que sobró.</h1>
        <p class="muted" style="margin:6px 4px 16px">Del mes pasado quedó plata en estos bolsillos. ${m ? `Te propongo mandarla a ${m.emoji} ${esc(m.name)}.` : ''} Tú decides.</p>
        <article class="card tight"><ul class="list">
          ${leftovers.map(({ x, v }) => `<li class="li"><div class="emoji">${x.emoji}</div><div class="grow"><div>${esc(x.name)}</div><div class="tiny muted">Sobraron ${fmt(v)}</div></div><label class="switch"><input type="checkbox" data-left="${x.id}" ${data.leftovers[x.id] ? 'checked' : ''}/><span></span></label></li>`).join('')}
        </ul></article>
        <p class="tiny muted" style="margin:8px 12px">Encendido = se mueve a ${m ? esc(m.name) : 'la meta principal'}. Apagado = se queda donde está.</p>
        <button class="btn btn-primary btn-block mt16" id="next">Seguir</button>`);
      $$('[data-left]', s.el).forEach((i) => i.addEventListener('change', () => (data.leftovers[i.dataset.left] = i.checked)));
      $('[data-back]', s.el).addEventListener('click', () => { step = 1; draw(); });
      $('#next', s.el).addEventListener('click', () => { step = 3; draw(); });
    }

    if (step === 3) {
      const m = main();
      const nequiNow = st.balance('nequi');
      const rest = absorber();
      s.set(`
        <div class="sheet-head"><button class="btn btn-ghost btn-sm" data-back>${icon('back', 18)} Atrás</button><strong>Reparto</strong><span style="width:70px"></span></div>
        ${stepsBar(3)}
        <h1>El reparto.</h1>
        <p class="muted" style="margin:6px 4px 16px">De los ${fmt(data.cop)} que llegaron a ${esc(recvName())}. Organizado por banco, como te gusta.</p>
        ${data.recv !== 'nu' ? `
        <div class="section-title" style="margin-top:8px"><h2><span class="dot" style="background:${st.account(data.recv)?.color}"></span> Se queda en ${esc(recvName())}.</h2></div>
        <article class="card"><div class="field" style="background:var(--fog)"><label>Lo que dejas en ${esc(recvName())}</label><input inputmode="numeric" data-amount="COP" id="keep" value="${data.keep ? formatInput(String(data.keep)) : ''}" placeholder="0"/></div><p class="tiny muted" style="margin:8px 4px 0">El resto se va a Nequi y a NU.</p></article>` : ''}

        <div class="section-title" style="margin-top:8px"><h2><span class="dot" style="background:#00a1b3"></span> A Nequi.</h2></div>
        <article class="card">
          ${dispNU() ? `<div class="row between small"><span class="muted">Colchón que quieres en Nequi</span><span class="num">${fmt(S.settings.nequiTarget || 0)}</span></div>
          <div class="row between small mt8"><span class="muted">Nequi tiene hoy</span><span class="num">${fmt(nequiNow)}</span></div>
          <p class="tiny muted" style="margin:6px 0 0">Ahí salen pateos, iCloud y HBO (${fmt(st.commitmentsFor('nequi'))} al mes) y el efectivo.</p>` : `<div class="row between small"><span class="muted">Compromisos por Nequi</span><span class="num">${fmt(st.commitmentsFor('nequi'))}</span></div>
          <div class="row between small mt8"><span class="muted">Día a día</span><span class="num">${fmt(S.settings.disponible)}</span></div>`}
          <div class="field mt12" style="background:var(--fog)"><label>Giro único ${esc(recvName())} → Nequi</label><input inputmode="numeric" data-amount="COP" id="giro" value="${formatInput(String(data.giro))}"/></div>
          ${nequiNow > 0 && !dispNU() ? `<button class="link mt8" id="minusNequi">Nequi ya tiene ${fmt(nequiNow)}: restarlo del giro</button>` : ''}
        </article>

        <div class="section-title"><h2><span class="dot" style="background:#8668ff"></span> Se queda en NU.</h2></div>
        <article class="card">
          <div class="row between small"><span class="muted">🧾 Lo fijo: compromisos de NU</span><span class="num">${fmt(compNU())}</span></div>
          <div class="row between small mt8"><span class="muted">🧾 Lo fijo: mercado, transporte e imprevistos</span><span class="num">${fmt(capsNU())}</span></div>
          ${dispNU() ? `<div class="row between small mt8"><span class="muted">🟢 Día a día (${fmt(dispNU() / 4)} por semana)</span><span class="num">${fmt(dispNU())}</span></div>` : ''}
          ${others().map((x) => `<div class="field mt8" style="background:var(--fog)"><label>${x.emoji} ${esc(x.name)} · <strong>le metes este mes</strong></label><input inputmode="numeric" data-amount="COP" data-pk="${x.id}" value="${data.pockets[x.id] ? formatInput(String(data.pockets[x.id])) : ''}" placeholder="0"/><div class="tiny muted">Ya tiene ${fmt(st.pocketBalance(x.id))}${x.target ? ` de ${fmtShort(x.target)}` : ''}. Queda en <span data-after="${x.id}">${fmt(st.pocketBalance(x.id) + (data.pockets[x.id] || 0))}</span>. ¿No cuadra? Corrígelo en Plan › Bolsillos.</div></div>`).join('')}
          ${m ? `<div class="row between mt12" style="padding-top:10px;border-top:1px solid var(--pebble)"><span><strong>${m.emoji} ${esc(m.name)}</strong><br><span class="tiny muted">${m.main ? 'Recibe lo que quede' : 'Recibe lo que quede · tú decides en qué se va'}</span></span><strong class="num h3" id="rest" style="color:${rest < 0 ? 'var(--ring-orange)' : 'var(--ink)'}">${fmt(rest)}</strong></div>` : ''}
        </article>

        ${data.arqUSD ? `<div class="section-title"><h2><span class="dot" style="background:#03aa49"></span> En ARQ.</h2></div><article class="card"><div class="row between"><span>Ahorro en dólares</span><strong class="num">${fmt(data.arqGot || data.arqUSD, 'USD')}</strong></div></article>` : ''}

        <p class="small muted" id="warn" style="margin:12px 8px">${rest < 0 ? `${esc(phrase('warn'))} Te pasaste ${fmt(-rest)}: baja algún bolsillo o el giro.` : ''}</p>
        <button class="btn btn-primary btn-block mt8" id="ok">Listo, guardar el reparto</button>`);
      bindAmountInputs(s.el);
      const recalc = () => {
        data.giro = inputToNumber($('#giro', s.el).value);
        if ($('#keep', s.el)) data.keep = inputToNumber($('#keep', s.el).value);
        $$('[data-pk]', s.el).forEach((i) => (data.pockets[i.dataset.pk] = inputToNumber(i.value)));
        $$('[data-after]', s.el).forEach((e) => (e.textContent = fmt(st.pocketBalance(e.dataset.after) + (data.pockets[e.dataset.after] || 0))));
        const r = absorber();
        const el = $('#rest', s.el);
        if (el) { el.textContent = fmt(r); el.style.color = r < 0 ? 'var(--ring-orange)' : 'var(--ink)'; }
        $('#warn', s.el).textContent = r < 0 ? `${phrase('warn')} Te pasaste ${fmt(-r)}: baja algún bolsillo o el giro.` : '';
      };
      $$('input', s.el).forEach((i) => i.addEventListener('input', recalc));
      $('#minusNequi', s.el)?.addEventListener('click', () => { data.giro = Math.max(0, data.giro - nequiNow); $('#giro', s.el).value = formatInput(String(data.giro)); recalc(); });
      $('[data-back]', s.el).addEventListener('click', () => { recalc(); step = leftovers.length ? 2 : 1; draw(); });
      $('#ok', s.el).addEventListener('click', () => {
        recalc();
        if (absorber() < 0) { toast('El reparto no cuadra todavía.'); return; }
        commit();
        s.close();
        openGiro(true);
      });
    }
  };

  const commit = () => {
    const toNU = data.usd - data.arqUSD;
    const rate = data.cop && toNU ? data.cop / toNU : null;
    const pid = st.uid('pay');
    if (data.cop) st.addTx({ type: 'income', amount: data.cop, account: data.recv, category: 'sueldo', item: 'sueldo', date: data.date, note: `Pago Deel ${periodLabel(p)}`, usd: toNU, rate, trm: data.trm, deelFee: data.fee, payday: pid });
    if (data.arqUSD) st.addTx({ type: 'income', amount: data.arqGot || data.arqUSD, account: 'arq', category: 'sueldo', item: 'sueldo', date: data.date, note: `Pago Deel ${periodLabel(p)} (directo a ARQ)`, usd: data.arqUSD, rate: rate || st.usdRate(), trm: data.trm, fee: data.arqUSD - (data.arqGot || data.arqUSD), payday: pid });
    const m = main();
    const goal = S.pockets.find((x) => x.main && !x.archived);
    // Sobrantes → meta principal
    for (const [id, on] of Object.entries(data.leftovers)) {
      const v = st.pocketBalance(id);
      if (on && goal && v > 0) st.addTx({ type: 'alloc', pocket: goal.id, fromPocket: id, amount: v, date: data.date, note: 'Sobrante del mes pasado' });
    }
    // Bolsillos
    for (const [id, v] of Object.entries(data.pockets)) {
      const x = st.pocket(id);
      if (v > 0 && x && !x.archived && id !== m?.id) st.addTx({ type: 'alloc', pocket: id, amount: v, date: data.date, savings: !!(x.target || x.main), note: 'Reparto del pago' });
    }
    const rest = absorber();
    if (m && rest > 0) st.addTx({ type: 'alloc', pocket: m.id, amount: rest, date: data.date, savings: !!m.main, note: 'Reparto del pago' });
    const transfers = [];
    if (data.giro > 0) transfers.push({ id: st.uid('tr'), from: data.recv, to: 'nequi', amount: data.giro, done: false });
    if (data.recv !== 'nu') {
      const toNu = data.cop - data.giro - keep();
      if (toNu > 0) transfers.push({ id: st.uid('tr'), from: data.recv, to: 'nu', amount: toNu, done: false });
    }
    S.plans[p.key] = { giroNequi: data.giro, recv: data.recv, pockets: { ...data.pockets, ...(m ? { [m.id]: Math.max(0, rest) } : {}) }, arqUSD: data.arqUSD, incomeCOP: data.cop, transfers };
    S.planTemplate = { arqUSD: data.arqUSD, pockets: Object.fromEntries(Object.entries(data.pockets).filter(([id]) => st.pocket(id) && id !== m?.id && !st.pocket(id).monthly)) };
    S.settings.monthlyUSD = data.usd;
    S.settings.deelFeeUSD = data.fee;
    if (rate) S.settings.fallbackRate = Math.round(rate);
    st.save();
  };

  draw();
}

// Checklist de transferencias del reparto
export function pendingTransfers(plan) {
  if (!plan) return [];
  if (plan.transfers) return plan.transfers.filter((t) => !t.done);
  return plan.steps && !plan.steps.giro && plan.giroNequi > 0 ? [{ from: 'nu', to: 'nequi', amount: plan.giroNequi }] : [];
}

export function openGiro(fresh = false) {
  const S = st.S();
  const p = st.currentPeriod();
  const plan = S.plans[p.key];
  if (!plan) { toast('Ya registraste el pago de este mes.'); return; }
  // Compatibilidad con planes viejos (un solo giro)
  if (!plan.transfers) {
    plan.transfers = plan.giroNequi > 0 ? [{ id: st.uid('tr'), from: 'nu', to: 'nequi', amount: plan.giroNequi, done: !!plan.steps?.giro, txId: plan.steps?.giroTx || null }] : [];
    st.save();
  }
  const s = sheet('');
  const draw = () => {
    const pend = plan.transfers.filter((t) => !t.done).length;
    s.set(`
      <h1 style="margin:8px 4px">${fresh ? esc(phrase('good')) : 'El reparto.'}</h1>
      <p class="muted" style="margin:6px 4px 16px">${fresh ? 'Reparto guardado. Los bolsillos de NU ya quedaron apartados.' : ''} ${pend ? `Te falta${pend > 1 ? 'n' : ''} ${pend} transferencia${pend > 1 ? 's' : ''}. Márcala${pend > 1 ? 's' : ''} cuando la${pend > 1 ? 's' : ''} hagas:` : '¡Todas las transferencias hechas!'}</p>
      <article class="card tight"><ul class="list">
        ${plan.transfers.map((t) => {
          const paid = t.paid || (t.done ? t.amount : 0);
          const gmf = st.account(t.from)?.id === 'bancolombia' ? ' · paga 4x1000 (~' + fmt(t.amount * 0.004) + ')' : ' · por llave';
          return `<li class="li ${t.done ? 'done' : ''}"><button class="check ${t.done ? 'on' : paid ? 'part' : ''}" data-tr="${t.id}">${icon('check', 16)}</button><div class="grow"><div class="ttl">${esc(st.account(t.from)?.name)} → ${esc(st.account(t.to)?.name)}</div><div class="tiny muted">${paid && !t.done ? `Van ${fmt(paid)} · faltan ${fmt(t.amount - paid)}` : gmf.slice(3)}</div></div><span class="amount">${fmt(t.amount)}</span></li>`;
        }).join('')}
      </ul></article>
      <p class="tiny muted" style="margin:8px 12px 0">¿Lo pasaste en partes (ej. por el tope de $3 M al día)? Toca el círculo y escribe cuánto pasaste esta vez.</p>
      <article class="card tight ${plan.arqUSD ? 'mt8' : 'hidden'}"><ul class="list">
        ${plan.arqUSD ? `<li class="li done"><span class="check on">${icon('check', 16)}</span><div class="grow"><div class="ttl">Deel → ARQ</div><div class="tiny muted">Ya registrado</div></div><span class="amount">${fmt(plan.arqUSD, 'USD')}</span></li>` : ''}
      </ul></article>
      <button class="btn btn-secondary btn-block mt16" data-close>Cerrar</button>`);
    s.el.querySelectorAll('[data-tr]').forEach((b) => b.addEventListener('click', () => {
      const t = plan.transfers.find((x) => x.id === b.dataset.tr);
      t.paid = t.paid || (t.done ? t.amount : 0);
      t.txIds = t.txIds || (t.txId ? [t.txId] : []);
      if (t.done) {
        t.txIds.forEach((id) => st.deleteTx(id));
        t.done = false; t.txId = null; t.txIds = []; t.paid = 0;
        st.save(); draw(); nav.refresh();
        return;
      }
      const left = t.amount - t.paid;
      const q = sheet(`
        <h3 class="sheet-title">${esc(st.account(t.from)?.name)} → ${esc(st.account(t.to)?.name)}</h3>
        <p class="small muted" style="margin:0 4px">¿Cuánto pasaste esta vez? ${t.paid ? `Ya van ${fmt(t.paid)}.` : ''} Faltan ${fmt(left)}.</p>
        <div class="amount-input"><input inputmode="numeric" data-amount="COP" id="v" value="${formatInput(String(left))}"/><div class="cur">COP</div></div>
        <button class="btn btn-primary btn-block" id="ok">Listo, lo pasé</button>`);
      bindAmountInputs(q.el);
      $('#ok', q.el).addEventListener('click', () => {
        const v = Math.min(left, inputToNumber($('#v', q.el).value));
        if (!v) return;
        const tx = st.addTx({ type: 'transfer', amount: v, account: t.from, toAccount: t.to, toAmount: v, note: 'Reparto del pago', date: todayISO() < p.start ? p.start : todayISO() });
        t.txIds.push(tx.id); t.txId = tx.id; t.paid += v;
        t.done = t.paid >= t.amount * 0.99; // si faltan pesitos por el 4x1000, igual queda listo
        // El 4x1000 que cobra Bancolombia también se anota, pa' que el saldo cuadre
        if (t.from === 'bancolombia') st.addTx({ type: 'expense', amount: Math.round(v * 0.004), account: 'bancolombia', category: 'imprevistos', item: 'imprevisto', note: '4x1000 Bancolombia', adjust: true, parentId: tx.id });
        st.save();
        q.close();
        toast(t.done ? phrase('paid') : `Van ${fmt(t.paid)}. Faltan ${fmt(t.amount - t.paid)}.`);
        draw();
        nav.refresh();
      });
    }));
  };
  draw();
  nav.refresh();
}

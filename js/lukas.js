// Lukas: la personalidad, las frases barranquilleras y el motor de consejos (100 % local).
import * as st from './store.js';
import { fmt, fmtShort } from './money.js';
import { todayISO, daysBetween, payDate, parseISO, iso, fmtDate, periodFromKey, relDay } from './dates.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// Pick estable por día (para que el saludo no cambie en cada render)
const daily = (arr, salt = '') => {
  const seed = [...(todayISO() + salt)].reduce((s, c) => s + c.charCodeAt(0), 0);
  return arr[seed % arr.length];
};

export const P = {
  greet: ['¡Habla, rey!', '¿Qué hubo, mi llave?', '¡Ajá, mi hermano!', 'Habla, cuadro.', 'Tírala, tírala plena.', 'Ajá papi.', 'Ey cole.', 'Dímelo, rey.'],
  good: ['¡Erda, qué nota!', '¡Así es que es!', 'Tú sí eres un duro, mi llave.', 'Eso está bacano.', 'Vas volando, rey.', 'Muy pesao lo que hiciste.', 'Moral de perro.', 'Eso va.'],
  warn: ['Ey, mi rey, pilas con eso.', 'Ombe, ¿y esa vaina?', 'Ajá, ¿y entonces?', 'Eche, mira esto.', 'Cule vaina.'],
  scold: ['Deja de gastar en tantas maricadas.', 'Ya vas a empezar cv.'],
  advice: ['Te la tiro plena:', 'Mira, mi llave, te digo una vaina:', 'Hermano, escucha esto:', 'Ponte las pilas:'],
  paid: ['¡Listo el pollo! ✓', 'Uno menos, mi rey.', 'Eso, pagaíto.', 'Ya salimos de una.'],
  payday: ['¡Yaca!', '¡Yaca!', '¡Yacaman!', '¡Yacayou!'],
  logged: ['Anotado, mi llave.', 'Listo, ya quedó.', 'Eso va, anotado.', 'Ajá, guardado.'],
  income: ['¡Cayó la plata, mi llave!', '¡Eso, rey! Plata que entra.'],
};

export const greeting = () => daily(P.greet);
export const phrase = (k) => pick(P[k]);

// ---------- Utilidades de análisis ----------
function periodFraction(p) {
  const total = daysBetween(p.start, p.end) + 1;
  const passed = Math.min(total, Math.max(1, daysBetween(p.start, todayISO()) + 1));
  return { total, passed, left: total - passed + 1, frac: passed / total };
}

export function disponibleInfo(p = st.currentPeriod()) {
  const s = st.blockSummary(p).disp;
  const { left, frac, total } = periodFraction(p);
  const remaining = s.budget - s.spent;
  // Por semana (lunes a domingo): lo que no gastas pasa a la siguiente, lo que te pasas se descuenta
  const t0 = todayISO();
  const tDate = parseISO(t0);
  const toSunday = (7 - tDate.getDay()) % 7;
  let weekEnd = iso(new Date(tDate.getFullYear(), tDate.getMonth(), tDate.getDate() + toSunday));
  if (weekEnd > p.end) weekEnd = p.end;
  const daysThrough = Math.min(total, Math.max(1, daysBetween(p.start, weekEnd) + 1));
  const perDayBudget = s.budget / total;
  const weekLeft = perDayBudget * daysThrough - s.spent;
  const weekStartRaw = iso(new Date(tDate.getFullYear(), tDate.getMonth(), tDate.getDate() - ((tDate.getDay() + 6) % 7)));
  const weekStart = weekStartRaw < p.start ? p.start : weekStartRaw;
  const weekBudget = perDayBudget * (daysBetween(weekStart, weekEnd) + 1);
  return { ...s, remaining, perDay: Math.max(0, remaining / left), daysLeft: left, frac, used: s.budget ? s.spent / s.budget : 0, weekLeft, weekEnd, weekStart, weekBudget };
}

// Los 4 sobres del mes
export function envelopes(p = st.currentPeriod()) {
  const S = st.S();
  const bs = st.blockSummary(p);
  const d = disponibleInfo(p);
  const main = S.pockets.find((x) => x.main && !x.archived);
  const absorber = st.absorberPocket(p);
  const special = absorber && absorber.id !== main?.id ? absorber : null;
  const out = [];
  if (main) { const g = goalInfo(main); out.push({ id: 'mudanza', emoji: main.emoji, name: main.name, left: g.saved, sub: g.target ? `de ${fmtShort(g.target)} · no se toca` : 'No se toca', value: g.target ? g.progress : 0, color: 'var(--ring-green)' }); }
  out.push({ id: 'fijo', emoji: '🧾', name: 'Lo fijo', left: bs.comp.budget - bs.comp.spent, sub: `de ${fmtShort(bs.comp.budget)} · compromisos, mercado, transporte`, value: bs.comp.budget ? bs.comp.spent / bs.comp.budget : 0, color: 'var(--ring-violet)', spentMode: true });
  out.push({ id: 'dia', emoji: '🟢', name: 'Día a día', left: d.weekLeft, sub: `esta semana (hasta el ${fmtDate(d.weekEnd)}) · ${fmtShort(Math.max(0, d.remaining))} en el mes`, value: d.weekBudget ? 1 - Math.max(0, d.weekLeft) / Math.max(1, d.weekBudget) : 0, color: 'var(--ring-teal)', spentMode: true });
  if (special) {
    const bal = st.pocketBalance(special.id);
    const put = st.txInPeriod(p).filter((t) => t.type === 'alloc' && t.pocket === special.id).reduce((s2, t) => s2 + t.amount, 0);
    out.push({ id: 'especial', emoji: special.emoji, name: special.name, left: bal, sub: put ? `de ${fmtShort(put)} · tú decides en qué` : 'Se llena el día de pago', value: put ? 1 - Math.max(0, bal) / put : 0, color: 'var(--ring-orange)', spentMode: true, pocket: special.id });
  }
  return out;
}

// Cuántos pagos te quedan antes de una fecha (incluye pagos hasta la fecha)
export function paydaysUntil(deadline) {
  const t = todayISO();
  let n = 0;
  const d = parseISO(t);
  for (let i = 1; i <= 36; i++) {
    const y = d.getFullYear() + Math.floor((d.getMonth() + i) / 12);
    const m = ((d.getMonth() + i) % 12) + 1;
    const pd = iso(payDate(y, m));
    if (pd > deadline) break;
    if (pd > t) n++;
  }
  return n;
}

export function goalInfo(pk) {
  const saved = st.pocketBalance(pk.id);
  const target = Number(pk.target) || 0;
  const missing = Math.max(0, target - saved);
  const pays = pk.deadline ? paydaysUntil(pk.deadline) : 0;
  const days = pk.deadline ? daysBetween(todayISO(), pk.deadline) : null;
  return { saved, target, missing, pays, perPay: pays ? missing / pays : missing, days, progress: target ? Math.min(1, saved / target) : 0 };
}

// ---------- Motor de consejos ----------
// Cada consejo: { id, level: 'good'|'warn'|'info'|'action', title, text, action?, prio }
export function adviceList() {
  const S = st.S();
  const p = st.currentPeriod();
  const out = [];
  const add = (a) => { if (!S.settings.dismissed[`${a.id}@${p.key}`]) out.push(a); };
  const { frac, left } = periodFraction(p);

  // 1. Día de pago
  if (!st.paydayDone(p)) {
    add({ id: 'payday', level: 'action', prio: 100, title: `${phrase('payday')} Llegó el pago.`, text: `Registra lo que te cayó de Deel y te armo el reparto: cuánto va a Nequi y cuánto se queda en NU por bolsillo.`, action: { label: 'Registrar pago', go: 'payday' } });
  }

  const plan = S.plans[p.key];
  const pendTr = plan?.transfers ? plan.transfers.filter((t) => !t.done) : plan && !plan.steps?.giro && plan.giroNequi > 0 ? [{ from: 'nu', to: 'nequi', amount: plan.giroNequi }] : [];
  if (st.paydayDone(p) && pendTr.length) {
    add({ id: 'giro', level: 'action', prio: 95, title: pendTr.length > 1 ? `Faltan ${pendTr.length} transferencias.` : 'Falta una transferencia.', text: pendTr.map((t) => `${st.account(t.from)?.name} → ${st.account(t.to)?.name}: ${t.paid ? `faltan ${fmt(t.amount - t.paid)}` : fmt(t.amount)}`).join(' · ') + '. Cuando las hagas, márcalas.', action: { label: 'Ver reparto', go: 'giro' } });
  }

  // 2. Compromisos vencidos o por vencer
  const cl = st.checklist(p);
  const late = cl.filter((c) => c.status === 'late');
  const soon = cl.filter((c) => c.status === 'today' || c.status === 'soon');
  if (late.length) add({ id: 'late', level: 'warn', prio: 90, title: `${phrase('warn')}`, text: `Tienes ${late.length === 1 ? 'un pago vencido' : `${late.length} pagos vencidos`}: ${late.map((c) => `${c.name} (${fmtShort(c.amount - c.paid)})`).join(', ')}. Si ya lo pagaste, márcalo en el checklist.`, action: { label: 'Ver checklist', go: 'checklist' } });
  if (soon.length) add({ id: 'soon', level: 'info', prio: 70, title: 'Se viene un pago.', text: soon.map((c) => `${c.name} ${fmtShort(c.amount - c.paid)} vence ${relDay(c.due)}`).join(' · ') + '.', action: { label: 'Ver checklist', go: 'checklist' } });

  // 3. Día a día
  const d = disponibleInfo(p);
  if (d.spent > d.budget) {
    add({ id: 'disp_over', level: 'warn', prio: 85, title: phrase('scold'), text: `Te pasaste ${fmtShort(d.spent - d.budget)} del Día a día. Lo que gastes de aquí al ${fmtDate(p.end)} sale de otro bolsillo, y eso es lo que no queríamos.` });
  } else if (d.used > frac + 0.15 && d.spent > 0) {
    add({ id: 'disp_fast', level: 'warn', prio: 80, title: phrase('warn'), text: `Vas en ${Math.round(d.used * 100)} % del Día a día y apenas va el ${Math.round(frac * 100)} % del mes. Para llegar bien, gasta máximo ${fmt(d.perDay)} al día.` });
  } else if (d.spent > 0 && d.used < frac - 0.1) {
    add({ id: 'disp_good', level: 'good', prio: 40, title: phrase('good'), text: `Vas suave con el Día a día: ${Math.round(d.used * 100)} % usado con ${Math.round(frac * 100)} % del mes corrido. Te quedan ${fmt(d.perDay)} por día.` });
  }

  // 4. Topes de gastos variables
  const spentI = st.spentByItem(p);
  const capped = st.allItems().filter(({ cat, item }) => cat.block !== 'ingreso' && item.cap);
  for (const { cat, item: c } of capped) {
    const s = spentI[`${cat.id}/${c.id}`] || 0;
    if (s > c.cap) add({ id: `cap_${c.id}`, level: 'warn', prio: 75, title: phrase('warn'), text: `${c.emoji} ${c.name}: llevas ${fmtShort(s)} y el tope era ${fmtShort(c.cap)}. Te pasaste ${fmtShort(s - c.cap)}.` });
    else if (s > c.cap * 0.8 && frac < 0.6) add({ id: `cap_${c.id}`, level: 'info', prio: 60, title: 'Ojo con ese tope.', text: `${c.emoji} ${c.name} ya va en ${Math.round((s / c.cap) * 100)} % y falta más de la mitad del mes.` });
  }

  // 5. Gastos hormiga
  const small = st.txInPeriod(p).filter((t) => t.type === 'expense' && t.category === 'comida' && t.amount < 30000);
  if (small.length >= 6) {
    const tot = small.reduce((s, t) => s + t.amount, 0);
    add({ id: 'hormiga', level: 'warn', prio: 65, title: phrase('scold'), text: `Van ${small.length} gasticos pequeños (domicilios, antojos, comida) que suman ${fmt(tot)}. Uno a uno no se siente, pero juntos sí, mi llave.` });
  }

  // 6. Meta principal (mudanza)
  const main = S.pockets.find((x) => x.main && !x.archived);
  if (main) {
    const g = goalInfo(main);
    if (!g.target) {
      add({ id: 'goal_target', level: 'info', prio: 55, title: `${phrase('advice')} ponle número a la ${main.name.toLowerCase()}.`, text: `Llevas ${fmt(g.saved)} guardados, pero sin una meta no sé si vas bien. Piensa en arriendo del primer mes, depósito, trasteo y lo básico para el apartamento en ${main.note?.split('·')[0]?.trim() || 'tu destino'}.`, action: { label: 'Definir meta', go: 'pockets' } });
    } else if (g.missing > 0) {
      add({ id: 'goal_pace', level: g.pays ? 'info' : 'warn', prio: 58, title: `${main.emoji} ${main.name}: te faltan ${fmtShort(g.missing)}.`, text: g.pays ? `Te quedan ${g.pays} ${g.pays === 1 ? 'pago' : 'pagos'} antes del ${fmtDate(main.deadline)}: necesitas meter ${fmt(g.perPay)} en cada uno.` : `Ya no hay más pagos antes del ${fmtDate(main.deadline)}. Toca recortar stand-by o Día a día para completarla.` });
    } else {
      add({ id: 'goal_done', level: 'good', prio: 50, title: `${phrase('good')} ¡${main.name} completa!`, text: `Ya tienes ${fmt(g.saved)}. Lo que siga entrando, piensa en reconstruir tu fondo de emergencia.` });
    }
  }

  // 7. Plata libre en NU sin asignar
  const nuFree = st.freeInAccount('nu');
  const capsLeft = capped.filter(({ item: c }) => (c.account || 'nu') === 'nu').reduce((s, { cat, item: c }) => s + Math.max(0, c.cap - (spentI[`${cat.id}/${c.id}`] || 0)), 0);
  const dispLeftNU = (S.settings.disponibleAccount || 'nu') === 'nu' ? Math.max(0, d.remaining) : 0;
  const compLeftNU = cl.filter((c) => !c.done && c.account === 'nu').reduce((s, c) => s + (c.amount - c.paid), 0);
  const loose = nuFree - capsLeft - dispLeftNU - compLeftNU;
  if (st.paydayDone(p) && loose > 200000) {
    add({ id: 'nu_free', level: 'info', prio: 45, title: `${phrase('advice')} tienes plata suelta en NU.`, text: `Hay ${fmt(loose)} en NU que no está en ningún bolsillo ni la necesitas para compromisos, topes o el Día a día. Mándala a ${main ? main.name : 'una meta'} o a una cajita para que rinda.`, action: { label: 'Mover a bolsillo', go: 'pockets' } });
  }

  // 8. Fin de periodo: sobrante del Día a día
  if (left <= 3 && d.remaining > 50000) {
    add({ id: 'disp_left', level: 'good', prio: 52, title: `${phrase('good')} Te sobra Día a día.`, text: `Quedan ${fmt(d.remaining)} del Día a día y faltan ${left} días. Puedes darte un gusto sin culpa o adelantarle a la ${main?.name.toLowerCase() || 'meta'}. Tú decides, rey.` });
  }

  // 9. Respaldo
  const lb = S.settings.lastBackup;
  if (S.transactions.filter((t) => !t.historic && !t.initial).length > 5 && (!lb || daysBetween(lb.slice(0, 10), todayISO()) > 7)) {
    add({ id: 'backup', level: 'warn', prio: 62, title: 'Haz una copia, mi llave.', text: lb ? `Tu última copia fue hace ${daysBetween(lb.slice(0, 10), todayISO())} días. Si se borra Safari, se pierde todo.` : 'Todavía no has hecho ninguna copia. Si se borra Safari o cambias de cel, se pierde todo.', action: { label: 'Hacer copia', go: 'backup' } });
  }

  // 10. Spread de Deel
  const pay = st.txInPeriod(p).find((t) => t.type === 'income' && t.category === 'sueldo' && t.usd && t.trm && t.account !== 'arq');
  if (pay) {
    const lost = pay.usd * pay.trm - pay.amount;
    const feeCOP = (pay.deelFee || 0) * pay.trm;
    if (lost > 0) add({ id: 'spread', level: 'info', prio: 30, title: 'Lo que se quedó Deel.', text: `Te dieron ${fmt(pay.rate)} por dólar y la TRM era ${fmt(pay.trm)}. Este mes Deel se quedó con ${fmt(lost)} (${((lost / (pay.usd * pay.trm)) * 100).toFixed(1)} %)${feeCOP ? `: ${fmt(feeCOP)} de comisión (US$${pay.deelFee}) y ${fmt(Math.max(0, lost - feeCOP))} de spread` : ''}.` });
  }

  // 11. 4x1000 en Nequi
  if (S.settings.nequiGMF) {
    const out = st.txInPeriod(p).filter((t) => t.account === 'nequi' && (t.type === 'expense' || t.type === 'transfer')).reduce((s, t) => s + t.amount, 0);
    if (out > 300000) add({ id: 'gmf', level: 'info', prio: 25, title: 'El 4x1000 de Nequi.', text: `Este mes llevas ~${fmt(out * 0.004)} en 4x1000 por lo que sale de Nequi. Lo que puedas pagar directo desde NU no lo paga.` });
  }

  // 11b. Bancolombia ya no es exenta
  const bcOut = st.txInPeriod(p).filter((t) => t.account === 'bancolombia' && !t.historic && (t.type === 'expense' || t.type === 'transfer')).reduce((s, t) => s + t.amount, 0);
  if (bcOut > 0) add({ id: 'gmf_bc', level: 'info', prio: 27, title: 'Ojo con Bancolombia.', text: `Ya no es tu cuenta exenta: lo que sacaste de ahí este mes (${fmt(bcOut)}) pagó ~${fmt(bcOut * 0.004)} de 4x1000. Si se puede por llave, mejor desde NU.` });

  // 12. Pensión en pausa
  const pen = S.recurring.find((r) => r.id === 'r_pension');
  if (pen && !pen.active) add({ id: 'pension', level: 'info', prio: 20, title: 'Hablando claro: la pensión.', text: 'La tienes en pausa. Como independiente, cotizar es obligatorio y la UGPP puede cobrar lo atrasado con intereses. Además, cada mes sin cotizar son ~4 semanas menos para tu pensión. Revísalo cuando puedas.' });

  // 13. Emergencia = mudanza
  if (main && /emergencia/i.test(main.note || '')) add({ id: 'emergency', level: 'info', prio: 22, title: 'Tu colchón está en la mudanza.', text: `Hoy la emergencia y la mudanza son la misma plata. Después de mudarte, arma otra vez un colchón de 1 a 3 meses de compromisos: entre ${fmtShort(st.commitmentsTotal())} y ${fmtShort(st.commitmentsTotal() * 3)}.` });

  // 14. Sin registrar
  const last = S.transactions.filter((t) => !t.historic).map((t) => t.date).sort().pop();
  if (S.onboarded && last && daysBetween(last, todayISO()) >= 3) add({ id: 'quiet', level: 'info', prio: 35, title: 'Ajá, ¿y entonces?', text: `Llevas ${daysBetween(last, todayISO())} días sin contarme nada. ¿No has gastado o se te olvidó anotar?`, action: { label: 'Contarle a Lukas', go: 'chat' } });

  // 15. Todo bien
  if (!out.some((a) => a.level === 'warn') && st.paydayDone(p)) add({ id: 'allgood', level: 'good', prio: 10, title: phrase('good'), text: 'Todo en orden: sin pagos vencidos y los topes bajo control. Sigue así, mi llave.' });

  return out.sort((a, b) => b.prio - a.prio);
}

export function dismiss(id) {
  const p = st.currentPeriod();
  st.S().settings.dismissed[`${id}@${p.key}`] = true;
  st.save();
}

// ---------- Reacciones al registrar ----------
export function reactTo(tx) {
  const S = st.S();
  const p = st.currentPeriod();
  if (tx.type === 'income') return `${phrase('income')} ${fmt(tx.amount, st.account(tx.account)?.currency)} en ${st.account(tx.account)?.name}.`;
  if (tx.type === 'transfer') return `${phrase('logged')} ${fmt(tx.amount, st.account(tx.account)?.currency)} de ${st.account(tx.account)?.name} a ${st.account(tx.toAccount)?.name}.`;
  if (tx.type !== 'expense') return phrase('logged');
  if (tx.pocket && st.category(tx.category)?.block !== 'disp') return `${phrase('logged')} Salió de ${st.pocket(tx.pocket)?.emoji} ${st.pocket(tx.pocket)?.name}: te quedan ${fmtShort(st.pocketBalance(tx.pocket))}.`;
  if (tx.recurring) {
    const item = st.checklist(p).find((c) => c.id === tx.recurring);
    return item?.done ? `${phrase('paid')} ${item.name} quedó listo.` : `${phrase('logged')} Abonaste a ${item?.name}: van ${fmtShort(item?.paid)} de ${fmtShort(item?.amount)}.`;
  }
  const g = st.category(tx.category);
  const c = st.item(tx.category, tx.item);
  if (g?.block === 'disp') {
    const d = disponibleInfo(p);
    if (tx.pocket) return `${phrase('logged')} Salió de ${st.pocket(tx.pocket)?.name}: te quedan ${fmtShort(st.pocketBalance(tx.pocket))}.`;
    if (d.weekLeft < 0) return `${phrase('scold')} Esta semana ya te pasaste ${fmtShort(-d.weekLeft)} del Día a día. Lo que te pasas se descuenta de la próxima.`;
    if (d.weekLeft < d.weekBudget * 0.25) return `${phrase('warn')} Esta semana te quedan ${fmtShort(d.weekLeft)} del Día a día, hasta el ${fmtDate(d.weekEnd)}.`;
    return `${phrase('logged')} Esta semana te quedan ${fmtShort(d.weekLeft)} del Día a día.`;
  }
  if (c?.cap) {
    const s = st.spentByItem(p)[`${g.id}/${c.id}`] || 0;
    if (s > c.cap) return `${phrase('warn')} ${c.name} ya pasó el tope: ${fmtShort(s)} de ${fmtShort(c.cap)}.`;
    return `${phrase('logged')} ${c.name}: ${fmtShort(s)} de ${fmtShort(c.cap)}.`;
  }
  return phrase('logged');
}

// ---------- Respuestas del chat ----------
export function statusText() {
  const p = st.currentPeriod();
  const d = disponibleInfo(p);
  const accs = st.activeAccounts().map((a) => `${a.name}: ${fmt(st.balance(a.id), a.currency)}`).join('\n');
  const pend = st.checklist(p).filter((c) => !c.done);
  return `${greeting()} Así vamos:\n\n${accs}\n\nPatrimonio: ${fmt(st.netWorthCOP())}\nDía a día: te quedan ${fmt(d.remaining)} (${fmt(d.perDay)}/día por ${d.daysLeft} días).${st.S().settings.nequiTarget ? `\nColchón Nequi: ${fmt(st.balance('nequi'))} de ${fmt(st.S().settings.nequiTarget)}.` : ''}\nCompromisos pendientes: ${pend.length ? pend.length + ' por ' + fmt(pend.reduce((s, c) => s + c.amount - c.paid, 0)) : 'ninguno, ¡todo pago!'}`;
}

export function pendingText() {
  const p = st.currentPeriod();
  const pend = st.checklist(p).filter((c) => !c.done);
  if (!pend.length) return `${phrase('good')} No te falta nada por pagar este mes.`;
  return `Te falta:\n${pend.map((c) => `• ${c.name}: ${fmt(c.amount - c.paid)}${c.due ? ` (vence ${relDay(c.due)})` : ''}`).join('\n')}`;
}

export function adviceText() {
  const list = adviceList().filter((a) => a.id !== 'allgood');
  if (!list.length) return `${phrase('good')} La verdad vas bien. Sigue anotando todo y no te descuides con el Día a día.`;
  const top = list.slice(0, 3);
  return `${phrase('advice')}\n\n${top.map((a) => `• ${a.title.replace(/\.$/, '')}: ${a.text}`).join('\n\n')}`;
}

export function goalText() {
  const S = st.S();
  const goals = S.pockets.filter((x) => !x.archived && (x.main || x.target));
  if (!goals.length) return 'No tienes metas todavía. Créalas en Plan › Bolsillos y te digo cuánto meter cada mes.';
  const main = goals.find((x) => x.main) || goals[0];
  const g = goalInfo(main);
  let head;
  if (!g.target) head = `${main.emoji} ${main.name}: llevas ${fmt(g.saved)}, pero no le has puesto meta. Ponle número en Plan › Bolsillos y te digo si vamos bien.`;
  else if (!g.missing) head = `¡Sí, rey, llegamos! ${phrase('good')} ${main.emoji} ${main.name}: ${fmt(g.saved)} de ${fmt(g.target)}.`;
  else head = `Todavía no, mi llave, pero vamos. ${main.emoji} ${main.name}: ${fmt(g.saved)} de ${fmt(g.target)} (${Math.round(g.progress * 100)} %). Faltan ${fmt(g.missing)}${g.pays ? `: ${fmt(g.perPay)} por pago en los próximos ${g.pays}` : ' y ya no quedan pagos antes de la fecha: toca recortar stand-by o Día a día'}.`;
  const rest = goals.filter((x) => x !== main).map((x) => {
    const gi = goalInfo(x);
    return `• ${x.emoji} ${x.name}: ${fmt(gi.saved)}${gi.target ? ` de ${fmt(gi.target)}${gi.missing ? '' : ' ✓'}` : ''}`;
  });
  const total = S.pockets.filter((x) => !x.archived).reduce((s2, x) => s2 + st.pocketBalance(x.id), 0);
  return `${head}${rest.length ? `\n\nLas otras:\n${rest.join('\n')}` : ''}\n\nEn total tienes apartados ${fmt(total)}${st.balance('arq') ? ` y ${fmt(st.balance('arq'), 'USD')} en ARQ` : ''}.`;
}

export const helpText = () => `${greeting()} Háblame como a un amigo, sin fórmulas:\n\n💸 «Almuerzo 20 lucas» · «tanqueé 80 mil con NU»\n🧾 «Almuerzo 20 y taxi 12» (varios de una)\n✅ «Pagué el internet» (sin monto, ya lo sé)\n🔁 «Pasé 500 mil de NU a Nequi»\n💰 «Me pagaron 1630 usd»\n❓ «¿Cuánto me queda?» · «¿Me alcanza pa' 100 lucas?» · «¿En qué gasté más?» · «¿Cuánto llevo en gasolina?» · «Estoy pelado» · «Tírala, ¿qué hago?»\n↩️ «Borra el último» si me equivoqué.`;

// ---------- Más respuestas del chat ----------
export function brokeText() {
  const p = st.currentPeriod();
  const d = disponibleInfo(p);
  const nuFree = st.freeInAccount('nu');
  if (d.remaining > 0) return `Ey, tranquilo mi llave, que pelado pelado no estás. Te quedan ${fmt(d.remaining)} del Día a día: ${fmt(d.perDay)} por día hasta el ${fmtDate(p.end)}. Lo que sí: aguanta los antojos unos días y llegas sobrado.`;
  return `Ajá, te la tiro plena: el Día a día ya se acabó (te pasaste ${fmt(-d.remaining)}). En NU hay ${fmt(Math.max(0, nuFree))} libres, pero eso es pa' gasolina, mercado e imprevistos. Aguanta hasta el ${fmtDate(p.nextPay)} que cae el pago. Moral de perro, que ya casi.`;
}

export function affordText(amount) {
  const p = st.currentPeriod();
  const d = disponibleInfo(p);
  if (!amount) return `Dime cuánto, mi llave. Por ahora te quedan ${fmt(Math.max(0, d.remaining))} del Día a día (${fmt(d.perDay)} por día).`;
  if (amount <= d.remaining - d.perDay * Math.max(0, d.daysLeft - 1) * 0.5) return `${phrase('good')} Sí te alcanza: después de gastar ${fmt(amount)} te quedan ${fmt(d.remaining - amount)} del Día a día pa' ${d.daysLeft} días.`;
  if (amount <= d.remaining) return `Te alcanza, pero justico: quedarías con ${fmt(d.remaining - amount)} pa' ${d.daysLeft} días (${fmt((d.remaining - amount) / Math.max(1, d.daysLeft))} por día). Si vas, que valga la pena.`;
  return `${phrase('warn')} No te alcanza del Día a día: te quedan ${fmt(Math.max(0, d.remaining))} y eso cuesta ${fmt(amount)}. Si lo haces, sale de otro bolsillo. ¿Seguro, rey?`;
}

export function topText() {
  const p = st.currentPeriod();
  const groups = st.groupSummary(p).filter((g) => g.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, 5);
  if (!groups.length) return 'Todavía no has gastado nada este mes, mi llave.';
  const total = groups.reduce((s, g) => s + g.spent, 0);
  return `Este mes la plata se te ha ido en:\n\n${groups.map((g, i) => `${i + 1}. ${g.emoji} ${g.name}: ${fmt(g.spent)}`).join('\n')}\n\n${groups[0].block === 'disp' ? `Ojo que lo primero es ${groups[0].name.toLowerCase()}, que es gusto, no necesidad.` : 'Lo que más pesa son cosas necesarias, eso está bien.'}`;
}

export function spentOnText(catId, itemId) {
  const p = st.currentPeriod();
  const c = st.category(catId);
  const i = st.item(catId, itemId);
  const byItem = st.spentByItem(p);
  const v = i ? byItem[`${catId}/${itemId}`] || 0 : st.spentByCategory(p)[catId] || 0;
  const name = i ? `${i.emoji} ${i.name}` : `${c?.emoji} ${c?.name}`;
  const cap = i?.cap;
  return `${name}: llevas ${fmt(v)} este mes${cap ? ` de un tope de ${fmt(cap)} (${Math.round((v / cap) * 100)} %)` : ''}.`;
}

export function balanceText(accId) {
  const a = st.account(accId);
  const pk = st.S().pockets.filter((x) => x.account === accId && !x.archived);
  let out = `${a.name}: ${fmt(st.balance(accId), a.currency)}`;
  if (pk.length) out += `\n${pk.map((x) => `• ${x.emoji} ${x.name}: ${fmt(st.pocketBalance(x.id))}`).join('\n')}\n• Libre: ${fmt(st.freeInAccount(accId), a.currency)}`;
  return out;
}

// Encerramento da sessão (#/encerrar) e correção de uma já salva (#/corrigir/ID).
import { go } from '../app.js';
import { data, active, saveSession, subjectOf } from '../store.js';
import { Timer } from '../timer.js';
import { grade, sessionTotal } from '../stats.js';
import finishTotal from './finish-total.js';
import { saveAndCelebrate } from './streak.js';
import { esc, pctTone, clock, perQuestion, plural, uid, toast, confirmBox } from '../util.js';

export default function finish(el, id) {
  const old = id && data.sessions.find((s) => s.id === id);
  const state = id ? null : active.load();
  if (!old && !state) { go(id ? 'estatisticas' : ''); return; }
  const t = state && Timer.restore(state);
  t?.pause();
  if (old ? old.spent : t.state.final) return finishTotal(el, { old, t });
  const base = old ? old.questions : t.questions;
  const pending = t ? t.current() : 0;

  const totalOnly = old && base.some((q) => q.ok == null);
  const wrong = new Set(old ? base.flatMap((q, i) => (q.ok === false ? [i] : [])) : state.wrong ?? []);
  const typed = {}; // erros digitados no modo "só o total"
  if (totalOnly) for (const s in old.totals) typed[s] = String(old.totals[s].n - old.totals[s].correct);
  let mode = totalOnly ? 'total' : 'marks', last = false;

  const list = () => (last ? [...base, { s: t.state.active, ms: pending, at: t.elapsed() }] : base);
  const groups = () => {
    const g = new Map();
    list().forEach((q, i) => g.set(q.s, [...(g.get(q.s) ?? []), i]));
    return [...g];
  };
  const valid = (s, n) => typed[s] !== undefined && /^\d+$/.test(typed[s]) && +typed[s] <= n;

  function result() {
    if (mode === 'marks') return grade(list(), { wrong });
    if (!groups().every(([s, ids]) => valid(s, ids.length))) return null;
    return grade(list(), { correctBy: Object.fromEntries(groups().map(([s, ids]) => [s, ids.length - typed[s]])) });
  }

  el.innerHTML = `<div class="head"><div><h1>${old ? 'Corrigir sessão' : 'Como você foi?'}</h1><p class="muted" id="info"></p></div>
      <div class="seg"><button data-m="marks">Marcar as erradas</button><button data-m="total">Só o total</button></div></div>
    ${t && pending >= 1000 ? `<label class="pick lone">Contar a questão em andamento (${clock(pending)}) como feita<input type="checkbox" id="last"></label>` : ''}
    <div id="groups"></div>
    <div class="card sum">
      <div><span class="muted small">Acerto na sessão</span><div class="big-n" id="rate"></div></div>
      <div class="actions">${old ? '' : '<button class="link quiet" id="drop">Descartar</button>'}<button class="btn" id="back">${old ? 'Cancelar' : 'Voltar à sessão'}</button>
      <button class="btn primary" id="save">Salvar</button></div></div>`;
  const $ = (s) => el.querySelector(s);

  // Atualiza só os números, para não perder o foco do campo ou botão em uso.
  function refresh() {
    const r = result(), tot = r && sessionTotal(r);
    $('#rate').innerHTML = tot?.n ? `${pctTone(tot.rate)} · ${tot.correct} de ${tot.n}` : '–';
    $('#save').disabled = !tot?.n;
    for (const [s, ids] of groups()) {
      const x = r?.totals[s], out = el.querySelector(`[data-r="${CSS.escape(s)}"]`);
      out.innerHTML = x ? `${pctTone(x.correct / x.n)} · ${x.correct} de ${x.n}` : `${plural(ids.length, 'questão', 'questões')}`;
    }
    if (t && !old) active.save({ ...t.state, wrong: [...wrong].filter((i) => i < base.length) });
  }

  function paint() {
    const qs = list(), ms = qs.reduce((a, q) => a + q.ms, 0);
    $('#info').textContent = `${plural(qs.length, 'questão', 'questões')}${qs.length ? ` · ${perQuestion(ms / qs.length)} por questão` : ''}`;
    for (const b of el.querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === mode);
    $('#groups').innerHTML = !qs.length ? '<div class="card empty"><h2>Nenhuma questão registrada</h2><p class="muted">Volte à sessão ou descarte.</p></div>'
      : groups().map(([s, ids]) => {
        const sub = subjectOf(s);
        return `<section class="card"><div class="sub"><span class="name"><i class="dot" style="--c:${esc(sub.color)}"></i>${esc(sub.name)}</span><span class="num muted" data-r="${esc(s)}"></span></div>
          ${mode === 'marks'
            ? `<p class="muted small">Clique nas questões que você errou.</p><div class="qs">${ids.map((i, k) => `<button class="q" data-i="${i}" aria-pressed="${wrong.has(i)}" title="${perQuestion(qs[i].ms)}">${k + 1}</button>`).join('')}</div>`
            : `<label class="total">Errei <input type="number" min="0" max="${ids.length}" step="1" inputmode="numeric" data-t="${esc(s)}" value="${esc(typed[s] ?? '')}"> de ${ids.length}</label>`}</section>`;
      }).join('') + (mode === 'total' ? '<p class="muted small chart-note">Sem saber quais foram erradas, esta sessão não entra no gráfico de acerto ao longo do tempo.</p>' : '');
    refresh();
  }

  $('#groups').addEventListener('click', (e) => {
    const b = e.target.closest('.q');
    if (!b) return;
    const i = +b.dataset.i;
    if (!wrong.delete(i)) wrong.add(i);
    b.setAttribute('aria-pressed', wrong.has(i));
    refresh();
  });
  $('#groups').addEventListener('input', (e) => { typed[e.target.dataset.t] = e.target.value; refresh(); });
  for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { mode = b.dataset.m; paint(); };
  $('#last')?.addEventListener('change', (e) => { last = e.target.checked; if (!last) wrong.delete(base.length); paint(); });
  $('#back').onclick = () => (old ? go('estatisticas') : go('sessao'));
  $('#drop')?.addEventListener('click', async () => {
    if (await confirmBox({ title: 'Descartar esta sessão?', text: 'As questões registradas serão perdidas.', ok: 'Descartar', danger: true })) { active.clear(); go(''); }
  });
  $('#save').onclick = () => {
    const r = result();
    if (!r) return;
    const session = old
      ? { id: old.id, startedAt: old.startedAt, endedAt: old.endedAt, activeMs: old.activeMs, ...r }
      : { id: uid(), startedAt: t.state.startedAt, endedAt: t.state.seenAt, activeMs: t.elapsed(), ...r };
    if (!old) active.clear();
    if (old) { saveSession(session); toast('Sessão corrigida.'); } else saveAndCelebrate(session);
    go(old ? 'estatisticas' : '');
  };
  paint();
}

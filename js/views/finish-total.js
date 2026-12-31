// Encerramento e correção das sessões em que as questões são informadas só no final.
import { go } from '../app.js';
import { active, saveSession, subjectOf } from '../store.js';
import { totalsFromCounts, sessionTotal } from '../stats.js';
import { saveAndCelebrate } from './streak.js';
import { esc, pctTone, hours, perQuestion, uid, toast, confirmBox } from '../util.js';

/** `old`: sessão salva em correção; `t`: Timer da sessão que está sendo encerrada. */
export default function finishTotal(el, { old, t }) {
  const spent = old ? old.spent : t.spent();
  const subjects = Object.keys(spent);
  const time = Object.values(spent).reduce((a, b) => a + b, 0);
  const typed = old
    ? Object.fromEntries(subjects.map((s) => {
      const x = old.totals[s];
      return [s, x ? { n: String(x.n), wrong: String(x.n - x.correct) } : { n: '0', wrong: '0' }];
    }))
    : t.state.typed ?? Object.fromEntries(subjects.map((s) => [s, { n: '', wrong: '' }]));

  const int = (v) => (/^\d{1,4}$/.test(v) ? +v : null);
  /** Campos vazios valem zero, exceto os erros de uma matéria com questões feitas. */
  function counts() {
    const out = {};
    for (const s of subjects) {
      const n = typed[s].n === '' ? 0 : int(typed[s].n);
      const wrong = typed[s].wrong === '' && !n ? 0 : int(typed[s].wrong);
      if (n == null || wrong == null || wrong > n) return null;
      out[s] = { n, correct: n - wrong };
    }
    return out;
  }

  el.innerHTML = `<div class="head"><div><h1>${old ? 'Corrigir sessão' : 'Como você foi?'}</h1><p class="muted">${hours(time)} de estudo. Informe quantas questões fez e quantas errou.</p></div></div>
    ${subjects.map((s) => {
      const sub = subjectOf(s);
      return `<section class="card" data-s="${esc(s)}"><div class="sub"><span class="name"><i class="dot" style="--c:${esc(sub.color)}"></i>${esc(sub.name)}</span><span class="num muted" data-r></span></div>
        <div class="counts"><label class="total">Fiz <input type="number" min="0" max="9999" step="1" inputmode="numeric" name="n" value="${esc(typed[s].n)}"> questões</label>
        <label class="total">Errei <input type="number" min="0" max="9999" step="1" inputmode="numeric" name="wrong" value="${esc(typed[s].wrong)}"></label></div>
        <p class="error small" role="alert"></p></section>`;
    }).join('')}
    <div class="card sum">
      <div><span class="muted small">Acerto na sessão</span><div class="big-n" id="rate"></div></div>
      <div class="actions">${old ? '' : '<button class="link quiet" id="drop">Descartar</button>'}<button class="btn" id="back">${old ? 'Cancelar' : 'Voltar à sessão'}</button>
      <button class="btn primary" id="save">Salvar</button></div></div>`;
  const $ = (s) => el.querySelector(s);

  function refresh() {
    const c = counts(), totals = c && totalsFromCounts(c, spent), all = totals && sessionTotal({ totals });
    for (const card of el.querySelectorAll('[data-s]')) {
      const { n, wrong } = typed[card.dataset.s], x = totals?.[card.dataset.s];
      card.querySelector('[data-r]').innerHTML = x ? `${pctTone(x.correct / x.n)} · ${perQuestion(x.ms / x.n)} por questão` : '';
      card.querySelector('.error').textContent = wrong !== '' && +wrong > +n ? 'Os erros não podem passar do total de questões.' : '';
    }
    $('#rate').innerHTML = all?.n ? `${pctTone(all.rate)} · ${all.correct} de ${all.n}` : '–';
    $('#save').disabled = !all?.n;
    if (t) active.save({ ...t.state, typed });
    return totals;
  }

  el.addEventListener('input', (e) => {
    typed[e.target.closest('[data-s]').dataset.s][e.target.name] = e.target.value;
    refresh();
  });
  $('#back').onclick = () => go(old ? 'estatisticas' : 'sessao');
  $('#drop')?.addEventListener('click', async () => {
    if (await confirmBox({ title: 'Descartar esta sessão?', text: `O tempo registrado (${hours(time)}) será perdido.`, ok: 'Descartar', danger: true })) { active.clear(); go(''); }
  });
  $('#save').onclick = () => {
    const totals = refresh();
    const base = old ? { id: old.id, startedAt: old.startedAt, endedAt: old.endedAt, activeMs: old.activeMs }
      : { id: uid(), startedAt: t.state.startedAt, endedAt: t.state.seenAt, activeMs: t.elapsed() };
    const session = { ...base, questions: [], spent, totals };
    if (!old) active.clear();
    if (old) { saveSession(session); toast('Sessão corrigida.'); } else saveAndCelebrate(session);
    go(old ? 'estatisticas' : '');
  };
  refresh();
  $('input').focus();
}

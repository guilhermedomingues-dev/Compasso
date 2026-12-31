// Partes visuais da sequência: blocos do Início, linha da sessão e editor dos Ajustes.
import { data, saveGoals, saveSession } from '../store.js';
import { compute, setGoal, EXTRA_MIN } from '../streak.js';
import { sessionTotal } from '../stats.js';
import { plural, pct, tone, hours, perQuestion, toast } from '../util.js';
import { icon } from '../icons.js';

const MIN = 60 * 1000;
const NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // semana começando na segunda
/** 90 -> "1h 30min"; 300 -> "5h" */
function dur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${m ? ` ${String(m).padStart(2, '0')}min` : ''}` : `${m}min`;
}
const left = (ms) => dur(Math.max(1, Math.ceil(ms / MIN)));
const done = (ms) => dur(Math.floor(ms / MIN));
const daysText = (n) => plural(n, 'dia seguido', 'dias seguidos');
const FREEZE = ['congelamento', 'congelamentos'];

const now = () => compute(data.sessions, data.goals);

function message({ current, today, frozen }) {
  const { status, ms, target } = today;
  if (status === 'met') return 'Meta de hoje cumprida. Até a próxima!';
  if (status === 'extra') return 'Dia extra! Você ganhou um congelamento.';
  if (status === 'rest') return 'Hoje é sua folga. Se estudar mesmo assim, ganha um congelamento.';
  const goal = ms ? `Faltam ${left(target - ms)} hoje` : `Estude ${dur(target / MIN)} hoje`;
  if (frozen) return `Um congelamento protegeu sua sequência. ${goal} para continuar.`;
  return current ? `${goal} para chegar a ${daysText(current + 1)}.` : `${goal} para começar uma sequência.`;
}

const MARK = {
  met: ['check', 'meta cumprida'], extra: ['plus', 'dia extra, ganhou um congelamento'], frozen: ['snowflake', 'protegido por um congelamento'],
  missed: ['minus', 'meta não cumprida'], rest: ['', 'folga'], pending: ['', 'hoje'], future: ['', 'dia de estudo'], none: ['', ''],
};

export const streakNow = now;

/** Blocos do Início. Sem metas ainda, vira um convite; com a sequência desligada, some. */
export function streakCards() {
  if (!data.goals.length) {
    return `<div class="banner streak-invite"><span>${icon('flame')}<b>Crie sua sequência de estudos</b><span class="muted">Escolha seus dias uma vez e o Compasso conta o resto.</span></span><a class="btn" href="#/ajustes">Escolher dias</a></div>`;
  }
  const s = now();
  if (!s) return '';
  const { ms, target, status } = s.today;
  const top = Math.max(MIN, ...s.week.map((d) => d.ms));
  const week = s.week.map((d, i) => {
    const [mark, text] = MARK[d.status], name = NAMES[ORDER[i]];
    const label = `${name}: ${[text, d.ms ? `${done(d.ms)} de estudo` : ''].filter(Boolean).join(', ') || 'sem estudo'}`;
    return `<li class="${d.key === s.today.key ? 'now' : ''}" title="${label}" aria-label="${label}">
      <div class="plot" aria-hidden="true">${d.ms ? `<span>${done(d.ms).replace(/(h) (\d+)min/, '$1$2')}</span>` : ''}<div class="col ${d.ms ? '' : 'zero'}" style="height:${Math.round((d.ms / top) * 112)}px"></div></div>
      <span class="day" aria-hidden="true">${name.slice(0, 3)}</span><span class="st" aria-hidden="true">${mark ? icon(mark, 16) : ''}</span></li>`;
  }).join('');
  return `<div class="cols">
    <section class="card c7"><header class="card-t">${icon('chart')}<h2>Atividade da semana</h2></header><ol class="wk">${week}</ol></section>
    <section class="card c5 today streak"><header class="card-t">${icon('target')}<h2>Meta de hoje</h2></header>
      ${target ? `<div class="of"><b>${done(ms)}</b><span class="muted">de ${dur(target / MIN)}</span></div>
      <div class="track" role="img" aria-label="${Math.min(100, Math.floor((ms / target) * 100))}% da meta"><i style="width:${Math.min(100, (ms / target) * 100)}%"></i></div>` : ''}
      <p class="msg">${message(s)}</p>
      <p class="keep"><span title="Usados sozinhos quando você falta em um dia de estudo">${icon('snowflake', 16)}${plural(s.credits, ...FREEZE)}</span><span>${icon('flame', 16)}Recorde de ${plural(s.best, 'dia', 'dias')}</span></p></section></div>`;
}

/** Linha discreta durante a sessão. Recebe o tempo da sessão em andamento. */
export function sessionLine(startedAt) {
  const s = compute(data.sessions, data.goals, startedAt);
  if (!s) return () => null;
  const { ms, target, extra, status } = s.today;
  return (elapsed) => {
    const total = ms + elapsed;
    if (status === 'met' || status === 'extra') return { ok: true, text: 'Meta de hoje já cumprida' };
    if (!target) return total >= extra ? { ok: true, text: 'Você ganhou um congelamento' } : { ok: false, text: `Dia extra: faltam ${left(extra - total)} para ganhar um congelamento` };
    return total >= target ? { ok: true, text: `Meta de hoje cumprida: ${daysText(s.current + 1)}` } : { ok: false, text: `Faltam ${left(target - total)} para a meta de hoje` };
  };
}

/** Salva a sessão e mostra o resumo de conclusão, com a meta cumprida ou o congelamento ganho. */
export function saveAndCelebrate(session) {
  const a = now();
  saveSession(session);
  const b = now(), t = sessionTotal(session);
  const msg = b && b.current > a.current ? `Meta cumprida! ${daysText(b.current)}.`
    : b && b.credits > a.credits ? 'Dia extra! Você ganhou um congelamento.' : '';
  const d = document.createElement('dialog');
  d.className = 'finale';
  d.setAttribute('aria-labelledby', 'fim');
  d.innerHTML = `<form method="dialog" class="panel"><h2 id="fim">Sessão concluída</h2>
    <dl class="strip">${[['Tempo', session.activeMs < MIN ? perQuestion(session.activeMs) : hours(session.activeMs)], ['Acertos', `${t.correct}/${t.n}`], ['Aproveitamento', pct(t.rate), tone(t.rate)]]
      .map(([l, v, cls = '']) => `<div><dt>${l}</dt><dd class="big-n ${cls}">${v}</dd></div>`).join('')}</dl>
    <p class="msg">${msg}</p><button class="btn primary big">Continuar</button></form>`;
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

/** Editor dos Ajustes. Salva sozinho a cada mudança. */
export function goalEditor(el) {
  const minutes = [...(data.goals.at(-1)?.minutes ?? Array(7).fill(0))];
  const used = () => minutes.filter((m) => m > 0);
  let same = new Set(used()).size < 2;
  let shared = used()[0] ?? 60;

  const field = (min, attr, name) => `<span class="hm"><input type="number" min="0" max="23" inputmode="numeric" data-h ${attr} value="${Math.floor(min / 60)}" aria-label="Horas ${name}">h
    <input type="number" min="0" max="59" step="5" inputmode="numeric" data-m ${attr} value="${min % 60}" aria-label="Minutos ${name}">min</span>`;

  function save() {
    if (data.goals.length || used().length) saveGoals(setGoal(data.goals, [...minutes]));
  }
  function paint() {
    const n = used().length, sum = used().reduce((a, b) => a + b, 0);
    el.innerHTML = `<header><h2>Sequência de estudos</h2><p class="muted">Marque os dias em que você estuda. Depois é só estudar: a contagem é automática.</p></header>
      <div class="days">${ORDER.map((d) => `<div class="day ${minutes[d] ? 'on' : ''}"><button type="button" data-day="${d}" aria-pressed="${minutes[d] > 0}">${NAMES[d]}</button>
        ${same ? '' : minutes[d] ? field(minutes[d], `data-of="${d}"`, `de ${NAMES[d]}`) : '<span class="muted small">folga</span>'}</div>`).join('')}</div>
      ${n ? `<div class="goal-time"><label class="check"><input type="checkbox" id="same" ${same ? 'checked' : ''}> Mesmo tempo em todos os dias</label>${same ? field(shared, 'data-of="all"', 'por dia') : ''}</div>
      <p><b>${plural(n, 'dia', 'dias')} por semana, ${dur(sum)} no total.</b></p>
      <ul class="rules muted small"><li>Cumpriu o tempo do dia: a sequência aumenta.</li><li>Dia de folga: a sequência fica como está.</li>
        <li>Estudou ${dur(Math.min(EXTRA_MIN, ...used()))} ou mais na folga: ganha um congelamento.</li><li>Não cumpriu em um dia de estudo: um congelamento é usado sozinho. Sem congelamento, a sequência recomeça.</li></ul>`
        : '<p class="muted small" >Nenhum dia marcado: a sequência fica desligada.</p>'}`;
  }

  el.onclick = (e) => {
    const d = e.target.closest('[data-day]')?.dataset.day;
    if (d == null) return;
    minutes[d] = minutes[d] ? 0 : shared;
    save(); paint();
    el.querySelector(`[data-day="${d}"]`).focus();
  };
  el.onchange = (e) => {
    if (e.target.id === 'same') {
      same = e.target.checked;
      if (same) { shared = Math.max(...used()); minutes.forEach((m, d) => { if (m) minutes[d] = shared; }); save(); }
      paint();
      return;
    }
    const of = e.target.dataset.of;
    if (!of) return;
    const get = (k, max) => Math.min(max, Math.max(0, Math.floor(+el.querySelector(`[data-${k}][data-of="${of}"]`).value || 0)));
    const old = of === 'all' ? shared : minutes[of], v = get('h', 23) * 60 + get('m', 59);
    if (!v) toast('Informe um tempo maior que zero. Para folga, desmarque o dia.');
    const next = v || old;
    if (of === 'all') { shared = next; minutes.forEach((m, d) => { if (m) minutes[d] = next; }); } else minutes[of] = next;
    save();
    // Espera o foco chegar ao próximo campo antes de redesenhar, para não perdê-lo.
    setTimeout(() => {
      const f = document.activeElement, sel = !el.contains(f) ? null : f.dataset.of ? `[data-${'h' in f.dataset ? 'h' : 'm'}][data-of="${f.dataset.of}"]` : f.dataset.day ? `[data-day="${f.dataset.day}"]` : f.id ? `#${f.id}` : null;
      if (el.contains(f) && f.matches('[data-day],#same')) return; // o clique em curso redesenha
      paint();
      if (sel) { const x = el.querySelector(sel); x?.focus(); x?.select?.(); }
    });
  };
  paint();
}

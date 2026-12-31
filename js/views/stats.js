import { go } from '../app.js';
import { data, deleteSession, subjectOf } from '../store.js';
import * as S from '../stats.js';
import { columns, line, bars } from '../charts.js';
import { enter, countUp } from '../motion.js';
import { esc, pct, pctTone, tone, level, perQuestion, hours, plural, dateShort, dateFull, toast, confirmBox } from '../util.js';

const PERIODS = [[0, 'Tudo', 'Todo o período'], [7, '7 dias', 'Últimos 7 dias'], [30, '30 dias', 'Últimos 30 dias'], [90, '90 dias', 'Últimos 90 dias']];
const PAGE = 15;
let subject = '', days = 0; // filtros mantidos ao trocar de tela

const chart = (id, title, sub) => `<section class="card"><header><h2>${title}</h2><p class="muted">${sub}</p></header><div id="${id}"></div></section>`;

export default function stats(el) {
  if (!data.sessions.length) {
    el.innerHTML = `<div class="head"><h1>Estatísticas</h1></div><div class="card empty"><h2>Ainda não há sessões</h2><p class="muted">Conclua a primeira sessão para ver seu desempenho aqui.</p><a class="btn primary" href="#/">Ir para o Início</a></div>`;
    return;
  }
  let shown = PAGE, stopCount = () => {}, redraw = () => {};
  const studied = data.subjects.filter((s) => data.sessions.some((x) => x.totals[s.id]));
  if (!studied.some((s) => s.id === subject)) subject = '';

  function paint() {
    const list = S.filter(data.sessions, { subject: subject || null, since: days ? Date.now() - days * 864e5 : 0 });
    const o = S.overview(list), time = S.byElapsed(list), rw = S.rightVsWrong(list), f = S.fatigue(time);
    const int = (v) => Math.round(v).toLocaleString('pt-BR');
    const metrics = [ // rótulo, valor, formato, explicação
      ['% de acerto', o.rate, pct, 'Total de acertos ÷ total de questões'], ['Média por sessão', o.avgRate, pct, 'Média das porcentagens de cada sessão'],
      ['Tempo por questão', o.msPer, perQuestion], ['Questões', o.n, int],
      ['Tempo nas certas', rw.right.msPer, perQuestion], ['Tempo nas erradas', rw.wrong.msPer, perQuestion],
      ['Sessões', o.sessions, int], ['Tempo em questões', o.ms, hours],
    ];
    stopCount();
    el.innerHTML = `<div class="head stats-head"><h1>Estatísticas</h1><div class="filters">
        <select id="fs" aria-label="Matéria"><option value="">Todas as matérias</option>${studied.map((s) => `<option value="${esc(s.id)}" ${s.id === subject ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
        <div class="seg" role="group" aria-label="Período">${PERIODS.map(([d, l, full]) => `<button data-days="${d}" aria-pressed="${d === days}" title="${full}">${l}</button>`).join('')}</div></div></div>
      ${!list.length ? '<div class="card empty"><h2>Nada neste filtro</h2><p class="muted">Escolha outra matéria ou período.</p></div>' : `
      <dl class="strip rows">${metrics.map(([l, v, fmt, h]) => `<div ${h ? `title="${h}"` : ''}><dt>${l}</dt><dd class="big-n ${fmt === pct ? tone(v) : ''}">${fmt(v)}</dd></div>`).join('')}</dl>
      ${f ? `<section class="card insight">${insight(f)}</section>` : ''}
      <div class="cols">
        ${chart('c-time', 'Acerto ao longo da sessão', 'Por minutos de estudo desde o início')}
        ${chart('c-pace', 'Ritmo ao longo da sessão', 'Tempo médio por questão, por minutos de estudo')}
        ${chart('c-pos', 'Acerto pela ordem da questão', 'Da primeira à última questão da sessão')}
        ${chart('c-day', 'Acerto por horário do dia', 'Quando você rende mais')}
        ${chart('c-trend', 'Evolução do acerto', 'Porcentagem em cada sessão')}
        ${chart('c-week', 'Questões por semana', 'Semanas começando na segunda-feira')}
        ${subject ? '' : chart('c-sub', 'Acerto por matéria', 'Da que mais precisa de atenção para a melhor') + chart('c-subt', 'Tempo por questão, por matéria', 'Da mais lenta para a mais rápida')}
        ${calendar()}
      </div>
      <section class="card"><header><h2>Histórico</h2></header><table class="stack"><thead><tr><th>Data</th><th>Matérias</th><th class="r">Questões</th><th class="r">Acerto</th><th class="r">Por questão</th><th></th></tr></thead><tbody id="hist"></tbody></table>
        <div class="row"><button class="btn" id="more">Mostrar mais</button></div></section>`}`;

    el.querySelector('#fs').onchange = (e) => { subject = e.target.value; shown = PAGE; paint(); };
    for (const b of el.querySelectorAll('[data-days]')) {
      b.onclick = () => { days = +b.dataset.days; shown = PAGE; paint(); el.querySelector(`[data-days="${days}"]`).focus(); };
    }
    redraw = () => {};
    const first = enter(el);
    if (!list.length) return;
    redraw = () => charts(list, time);
    redraw(); history(list);
    if (first) stopCount = countUp(el, metrics);
  }

  /** Segue o filtro de matéria, mas não o de período: mostra sempre 12 meses. */
  function calendar() {
    const y = S.yearByDay(S.filter(data.sessions, { subject: subject || null }));
    const month = new Intl.DateTimeFormat('pt-BR', { month: 'long' });
    return `<section class="card c12"><header><h2>Calendário de estudos</h2><p class="muted">Últimos 12 meses: ${plural(y.active, 'dia com estudo', 'dias com estudo')}</p></header>
      <div class="year">${y.months.map((m) => {
        const on = m.days.filter((d) => d.ms), name = month.format(m.at);
        return `<div><h3>${name}</h3><div class="month" role="img" aria-label="${name}: ${plural(on.length, 'dia', 'dias')}, ${hours(on.reduce((a, d) => a + d.ms, 0))}">${m.days.map((d, i) =>
          `<i class="${d.future ? 'dx' : `d${d.level}`}" ${i ? '' : `style="grid-column:${m.offset + 1}"`} title="${dateShort(d.at)}: ${d.ms ? hours(d.ms) : 'sem estudo'}"></i>`).join('')}</div></div>`;
      }).join('')}</div>
      <div class="scale small muted" aria-hidden="true"><span>Menos</span>${[0, 1, 2, 3, 4].map((l) => `<i class="d${l}"></i>`).join('')}<span>Mais</span></div></section>`;
  }

  function insight({ from, to, delta }) {
    const p = Math.round(Math.abs(delta) * 100), a = `Do início (${from.label} min) até ${to.label} min de sessão, seu acerto`;
    if (p < 3) return `${a} se mantém estável, em torno de <b>${pctTone(to.rate)}</b>.`;
    return `${a} ${delta < 0 ? 'cai' : 'sobe'} de <b>${pctTone(from.rate)}</b> para <b>${pctTone(to.rate)}</b>.`;
  }

  function charts(list, time) {
    const $ = (id) => el.querySelector(`#${id}`);
    const p = { max: 1, tick: pct, msg: 'Disponível para sessões ao vivo com as erradas marcadas.' };
    const acc = (rows, unit = '') => rows.map((r) => ({
      label: r.label, value: r.rate, tone: tone(r.rate), color: r.graded ? `var(--${{ low: 'red', high: 'green' }[level(r.rate)]})` : undefined, small: r.graded < S.SMALL_SAMPLE, cells: [r.label + unit, pct(r.rate), r.graded],
      tip: `${r.label}${unit}\n${r.graded ? `${pct(r.rate)} de acerto\n${r.correct} de ${plural(r.graded, 'questão', 'questões')}` : 'sem questões'}`,
    }));
    columns($('c-time'), acc(time, ' min'), { ...p, head: ['Minutos', 'Acerto', 'Questões'] });
    columns($('c-pos'), acc(S.byPosition(list)), { ...p, head: ['Questão nº', 'Acerto', 'Questões'] });
    columns($('c-day'), acc(S.byDayPart(list)), { ...p, head: ['Horário', 'Acerto', 'Questões'], note: 'Madrugada 0h–6h, manhã 6h–12h, tarde 12h–18h, noite 18h–24h.' });
    // Eixo em minutos inteiros pares, para as três marcas serem valores redondos.
    const top = Math.max(...time.map((r) => r.msPer ?? 0)), unit = top > 60000 ? 120000 : 20000;
    columns($('c-pace'), time.map((r) => ({
      label: r.label, value: r.msPer, small: r.n < S.SMALL_SAMPLE, cells: [`${r.label} min`, perQuestion(r.msPer), r.n],
      tip: `${r.label} min\n${perQuestion(r.msPer)} por questão\n${plural(r.n, 'questão', 'questões')}`,
      short: r.msPer == null ? '' : `${Math.floor(Math.round(r.msPer / 1000) / 60)}:${String(Math.round(r.msPer / 1000) % 60).padStart(2, '0')}`,
    })), { max: Math.max(unit, Math.ceil(top / unit) * unit), tick: (v) => (v >= 60000 ? `${v / 60000}min` : `${v / 1000}s`), head: ['Minutos', 'Por questão', 'Questões'], msg: 'Disponível para sessões registradas ao vivo.' });
    line($('c-trend'), S.trend(list).map((t) => ({
      label: dateShort(t.at), value: t.rate, tone: tone(t.rate), cells: [dateFull(t.at), pct(t.rate), t.n],
      tip: `${dateFull(t.at)}\n${pct(t.rate)} de acerto\n${t.correct} de ${plural(t.n, 'questão', 'questões')}`,
    })), { max: 1, tick: pct, head: ['Sessão', 'Acerto', 'Questões'], msg: 'Aparece a partir da segunda sessão.' });
    columns($('c-week'), S.weekly(list).map((w, i, l) => ({
      color: i === l.length - 1 ? 'var(--primary)' : undefined,
      label: dateShort(w.at), value: w.n, cells: [dateShort(w.at), w.n, hours(w.ms)],
      tip: `Semana de ${dateShort(w.at)}\n${plural(w.n, 'questão', 'questões')}\n${hours(w.ms)}`,
    })), { tick: (v) => Math.round(v).toLocaleString('pt-BR'), head: ['Semana', 'Questões', 'Tempo'] });
    if (subject) return;
    const per = Object.entries(S.bySubject(list)).map(([id, t]) => ({ ...t, sub: subjectOf(id) }));
    const rows = (key, fmt) => per.slice().sort((a, b) => b[key] - a[key]).map((t) => ({
      label: t.sub.name, value: t[key], cells: [t.sub.name, fmt(t[key]), t.n],
      tip: `${t.sub.name}\n${pct(t.rate)} de acerto · ${perQuestion(t.msPer)}\n${plural(t.n, 'questão', 'questões')}`,
    }));
    $('c-sub').innerHTML = `<ul class="skills">${per.slice().sort((a, b) => a.rate - b.rate).map((t) => `<li><span class="name"><i class="dot" style="--c:${esc(t.sub.color)}"></i>${esc(t.sub.name)}</span>
      <div class="hitrate ${level(t.rate)}"><div class="track"><i style="width:${t.rate * 100}%"></i></div><b class="num">${pct(t.rate)}</b><span class="muted small num" title="acertos / questões">${t.correct}/${t.n}</span></div></li>`).join('')}</ul>`;
    bars($('c-subt'), rows('msPer', perQuestion), { tick: perQuestion, head: ['Matéria', 'Por questão', 'Questões'] });
  }

  function history(list) {
    const all = list.slice().reverse(), body = el.querySelector('#hist'), more = el.querySelector('#more');
    body.innerHTML = all.slice(0, shown).map((x) => {
      const t = S.sessionTotal(x);
      return `<tr><td class="wide num">${dateFull(x.startedAt)}</td><td class="wide">${Object.keys(x.totals).map((s) => `<span class="name"><i class="dot" style="--c:${esc(subjectOf(s).color)}"></i>${esc(subjectOf(s).name)}</span>`).join('')}</td>
        <td class="r" data-l="Questões">${t.n}</td><td class="r" data-l="Acerto"><b>${pctTone(t.rate)}</b></td><td class="r" data-l="Por questão">${perQuestion(t.ms / t.n)}</td>
        <td class="r wide acts"><button class="link" data-edit="${esc(x.id)}">Corrigir</button> <button class="link quiet" data-del="${esc(x.id)}">Excluir</button></td></tr>`;
    }).join('');
    more.hidden = all.length <= shown;
    more.onclick = () => { shown += PAGE; history(list); };
    body.onclick = async (e) => {
      const { edit, del } = e.target.dataset;
      if (edit) go(`corrigir/${edit}`);
      if (!del) return;
      const s = data.sessions.find((x) => x.id === del);
      if (await confirmBox({ title: 'Excluir esta sessão?', text: `Sessão de ${dateFull(s.startedAt)}, com ${plural(S.sessionTotal(s).n, 'questão', 'questões')}. Não dá para desfazer.`, ok: 'Excluir', danger: true })) {
        deleteSession(del); toast('Sessão excluída.');
        if (data.sessions.length) paint(); else go('estatisticas');
      }
    };
  }
  paint();

  // Os gráficos são desenhados na largura do card: refaz quando ela muda.
  let width = el.clientWidth, timer;
  const resize = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (el.clientWidth !== width) { width = el.clientWidth; el.classList.remove('enter'); redraw(); } }, 150);
  };
  window.addEventListener('resize', resize);
  return () => { window.removeEventListener('resize', resize); clearTimeout(timer); stopCount(); };
}

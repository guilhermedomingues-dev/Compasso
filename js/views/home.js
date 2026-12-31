import { go } from '../app.js';
import { data, active, subjectOf } from '../store.js';
import { overview, bySubject } from '../stats.js';
import { Timer } from '../timer.js';
import { streakCards, streakNow } from './streak.js';
import { enter, countUp } from '../motion.js';
import { esc, pct, pctTone, tone, level, clock, hours, perQuestion, ago, plural, confirmBox } from '../util.js';

const MODE = 'compasso:modo';

export default function home(el) {
  const subjects = data.subjects.filter((s) => !s.archived);
  const open = active.load();
  const progress = open && (open.final ? `${clock(Timer.restore(open).elapsed())} de estudo` : plural(open.questions.length, 'questão', 'questões'));
  const all = overview(data.sessions), per = bySubject(data.sessions);
  const rows = data.subjects.filter((s) => !s.archived || per[s.id]);

  const streak = subjects.length ? streakNow() : null;
  const int = (v) => Math.round(v).toLocaleString('pt-BR');
  const metrics = [ // rótulo, valor, formato, complemento
    ['Acerto', all.rate, pct, `${int(all.correct)} ${all.correct === 1 ? 'certa' : 'certas'}`],
    ['Tempo em questões', all.ms, hours, plural(all.sessions, 'sessão', 'sessões')],
    ...(streak ? [['Sequência', streak.current, int, streak.current === 1 ? 'dia seguido' : 'dias seguidos']] : []),
    ['Questões feitas', all.n, int, 'em todo o período'],
    ['Tempo por questão', all.msPer, perQuestion, 'em média'],
  ];

  el.innerHTML = `
    ${open ? `<div class="banner"><span><b>Sessão em andamento</b> <span class="muted">· ${progress}</span></span>
      <span><button class="link quiet" id="drop">Descartar</button> <button class="btn primary" id="back">Retomar</button></span></div>` : ''}
    <div class="head"><div><h1>Início</h1><p class="muted">${data.sessions.length ? 'Seu desempenho em todas as sessões.' : 'Vamos começar?'}</p></div>
      ${subjects.length ? `<button class="btn primary big" id="start" ${open ? 'disabled title="Encerre ou descarte a sessão em andamento"' : ''}>Iniciar sessão de estudos</button>` : ''}</div>
    ${!subjects.length ? `<div class="card empty"><h2>Cadastre suas matérias</h2><p class="muted">Antes da primeira sessão, diga o que você estuda.</p><a class="btn primary" href="#/ajustes">Ir para Ajustes</a></div>` : ''}
    ${data.sessions.length ? `<dl class="strip" tabindex="0" aria-label="Resumo">${metrics.map(([l, v, f, note]) =>
      `<div><dt>${l}</dt><dd class="big-n ${f === pct ? tone(v) : ''}">${f(v)}</dd><dd class="note">${note}</dd></div>`).join('')}</dl>` : ''}
    ${subjects.length ? streakCards() : ''}
    ${rows.length ? `<section class="card"><header class="card-t"><h2>Por matéria</h2></header><table class="stack" role="table">
      <thead role="rowgroup"><tr role="row"><th role="columnheader">Matéria</th><th role="columnheader" title="Total de acertos ÷ total de questões">Acerto</th>
      <th role="columnheader" class="r" title="Média das porcentagens de cada sessão">Média por sessão</th><th role="columnheader" class="r">Tempo por questão</th><th role="columnheader" class="r">Último estudo</th></tr></thead>
      <tbody role="rowgroup">${rows.map((s) => {
        const t = per[s.id];
        return `<tr role="row"><td role="cell" class="wide"><span class="name"><i class="dot" style="--c:${esc(s.color)}"></i>${esc(s.name)}</span></td>
          <td role="cell" class="wide">${t ? `<div class="hitrate ${level(t.rate)}"><div class="track"><i style="width:${t.rate * 100}%"></i></div><b>${pct(t.rate)}</b><span class="muted small" title="acertos / questões">${t.correct}/${t.n}</span></div>` : '<span class="muted">Nenhuma questão ainda</span>'}</td>
          <td role="cell" class="r" data-l="Média por sessão">${pctTone(t?.avgRate)}</td>
          <td role="cell" class="r" data-l="Tempo por questão">${perQuestion(t?.msPer)}</td><td role="cell" class="r muted" data-l="Último estudo">${t ? ago(t.last) : '–'}</td></tr>`;
      }).join('')}</tbody></table></section>` : ''}
    <dialog id="new"><form method="dialog"><h2>O que você vai estudar?</h2><p class="muted">Escolha uma ou mais matérias. O cronômetro começa em seguida.</p>
      <div class="picks">${subjects.map((s) => `<label class="pick"><i class="dot" style="--c:${esc(s.color)}"></i>${esc(s.name)}<input type="checkbox" name="s" value="${esc(s.id)}"></label>`).join('')}</div>
      <h3>Como quer registrar as questões?</h3>
      <div class="picks modes">
        <label class="pick"><span>Ao vivo<small class="muted">Aperte espaço a cada questão. Gera todas as estatísticas.</small></span><input type="radio" name="mode" value="live"></label>
        <label class="pick"><span>Só no final<small class="muted">O cronômetro corre e, ao encerrar, você informa quantas fez e quantas errou.</small></span><input type="radio" name="mode" value="final"></label>
      </div>
      <div class="actions"><button class="btn" value="no" formnovalidate>Cancelar</button><button class="btn primary" value="yes" id="ok" disabled>Começar</button></div></form></dialog>`;

  const $ = (s) => el.querySelector(s), dlg = $('#new');
  const picked = []; // na ordem do clique: a primeira escolhida começa ativa
  const mode = dlg.querySelector('form').elements.mode;
  mode.value = localStorage.getItem(MODE) === 'final' ? 'final' : 'live'; // repete a última escolha
  dlg.addEventListener('change', (e) => {
    if (e.target.name !== 's') return;
    if (e.target.checked) picked.push(e.target.value); else picked.splice(picked.indexOf(e.target.value), 1);
    $('#ok').disabled = !picked.length;
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'yes' || !picked.length) return;
    localStorage.setItem(MODE, mode.value);
    active.save(Timer.start(picked, { final: mode.value === 'final' }).state);
    go('sessao');
  });
  $('#start')?.addEventListener('click', () => { dlg.returnValue = ''; dlg.showModal(); });
  $('#back')?.addEventListener('click', () => go(open.finishing ? 'encerrar' : 'sessao'));
  $('#drop')?.addEventListener('click', async () => {
    if (await confirmBox({ title: 'Descartar esta sessão?', text: `Você perde o que foi registrado (${progress}) em ${open.subjects.map((s) => subjectOf(s).name).join(', ')}.`, ok: 'Descartar', danger: true })) {
      active.clear(); go('');
    }
  });

  return enter(el) && data.sessions.length ? countUp(el, metrics) : undefined;
}

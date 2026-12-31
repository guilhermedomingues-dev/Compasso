import { go } from '../app.js';
import { active, subjectOf } from '../store.js';
import { Timer } from '../timer.js';
import { sessionLine } from './streak.js';
import { esc, clock, perQuestion, hours, confirmBox } from '../util.js';

export default function session(el) {
  const saved = active.load();
  if (!saved) { go(''); return; }
  const t = Timer.restore(saved);
  t.state.finishing = false;
  const save = () => active.save(t.state);
  const { final } = t.state;
  const subs = t.state.subjects.map(subjectOf);

  el.className = 'session';
  const opening = !t.questions.length && t.elapsed() < 1000 ? '<div class="opening"></div>' : '';
  el.innerHTML = `${opening}
    <div class="chips" ${subs.length < 2 ? 'aria-label="Matéria"' : ''}>${subs.map((s, i) =>
      `<button class="chip" data-s="${esc(s.id)}" style="--c:${esc(s.color)}"><i class="dot"></i>${esc(s.name)} <span class="num" data-n></span>${subs.length > 1 && i < 9 ? `<kbd>${i + 1}</kbd>` : ''}</button>`).join('')}</div>
    <div class="clock" id="clock" role="timer"></div>
    <p class="muted" id="status"></p>
    <p class="goal" id="goal" hidden></p>
    ${final ? `<p class="muted hint">Ao encerrar, você informa quantas questões fez e quantas errou.${subs.length > 1 ? '<br>Ao mudar de matéria, troque aqui também para separar o tempo.' : ''}</p>` : `<div class="live"><div><b id="cur"></b><span class="muted small">questão atual</span></div>
      <div><b id="count"></b><span class="muted small">questões feitas</span></div>
      <div><b id="avg"></b><span class="muted small">média por questão</span></div></div>
    <button class="btn primary done" id="done">Concluí a questão<kbd>Espaço</kbd></button>`}
    <div class="row"><button class="btn" id="pause"></button>${final ? '' : '<button class="btn" id="undo">Desfazer<kbd>Backspace</kbd></button>'}<button class="btn" id="end">Encerrar sessão</button></div>`;
  const $ = (s) => el.querySelector(s);
  let asking = false;
  const goalLine = sessionLine(t.state.startedAt);

  function paint() {
    const now = Date.now();
    $('#clock').textContent = clock(t.elapsed(now));
    const goal = goalLine(t.elapsed(now));
    $('#goal').hidden = !goal;
    if (goal) { $('#goal').textContent = goal.text; $('#goal').classList.toggle('ok', goal.ok); }
    if (!final) {
      $('#cur').textContent = clock(t.current(now));
      $('#count').textContent = t.questions.length;
      $('#avg').textContent = perQuestion(t.average());
      $('#done').disabled = !t.running;
      $('#undo').disabled = !t.questions.length;
    }
    const spent = final && subs.length > 1 ? t.spent(now) : null;
    $('#pause').innerHTML = `${t.running ? 'Pausar' : 'Continuar'}<kbd>P</kbd>`;
    $('#status').textContent = t.running ? '' : 'Pausado';
    el.classList.toggle('paused', !t.running);
    for (const c of el.querySelectorAll('.chip')) {
      c.setAttribute('aria-pressed', c.dataset.s === t.state.active);
      c.querySelector('[data-n]').textContent = final ? (spent ? clock(spent[c.dataset.s]) : '') : t.count(c.dataset.s) || '';
    }
    document.title = `${clock(t.elapsed(now))} · Compasso`;
  }

  // Notebook suspenso ou aba congelada: só quem estudava sabe se o tempo vale.
  async function alive() {
    if (asking) return false;
    const gap = t.tick();
    if (!gap) return true;
    asking = true;
    const back = Date.now();
    const off = await confirmBox({
      title: 'Você continuou estudando?',
      text: `A página ficou ${hours(gap)} sem atividade, talvez com o notebook suspenso. Esse tempo deve contar?`,
      ok: 'Descontar', cancel: 'Contar',
    });
    t.state.seenAt = Date.now();
    if (off) t.discount(gap + Date.now() - back);
    asking = false; save(); paint();
    return false;
  }

  async function act(fn) {
    if (asking || !(await alive())) return;
    fn(); save(); paint();
  }
  const done = () => act(() => t.complete());
  const pause = () => act(() => (t.running ? t.pause() : t.resume()));
  const undo = () => act(() => {
    t.undo();
    // Marcas de erro feitas antes de voltar à sessão não podem valer para outra questão.
    t.state.wrong = t.state.wrong?.filter((i) => i < t.questions.length);
  });
  const pick = (id) => act(() => t.switchTo(id));
  const end = () => act(() => { t.pause(); t.state.finishing = true; go('encerrar'); });

  if (!final) { $('#done').onclick = done; $('#undo').onclick = undo; }
  $('#pause').onclick = pause; $('#end').onclick = end;
  for (const c of el.querySelectorAll('.chip')) c.onclick = () => pick(c.dataset.s);

  const key = (e) => {
    if (asking || e.ctrlKey || e.metaKey || e.altKey) return;
    const fn = e.code === 'Space' ? (final ? () => {} : done) : e.key.toLowerCase() === 'p' ? pause : e.key === 'Backspace' && !final ? undo
      : subs.length > 1 && subs[e.key - 1] ? () => pick(subs[e.key - 1].id) : null;
    if (!fn) return;
    e.preventDefault(); // evita que o espaço também acione o botão em foco
    if (e.type === 'keydown' && !e.repeat) fn();
  };
  document.addEventListener('keydown', key);
  document.addEventListener('keyup', key);
  const loop = setInterval(async () => { if (await alive()) paint(); }, 250);
  const saver = setInterval(save, 2000);
  window.addEventListener('pagehide', save);
  save(); paint();

  return () => {
    clearInterval(loop); clearInterval(saver);
    document.removeEventListener('keydown', key); document.removeEventListener('keyup', key);
    window.removeEventListener('pagehide', save);
    t.pause(); save();
    document.title = 'Compasso';
  };
}

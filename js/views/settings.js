import { data, auth, saveSubjects, isDemo } from '../store.js';
import { goalEditor } from './streak.js';
import { esc, uid, toast, COLORS, COLOR_NAMES } from '../util.js';

const same = (a, b) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');

export default function settings(el) {
  let picking = null;
  const change = (id, patch) => { saveSubjects(data.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s))); paint(); };
  const taken = (name, id) => data.subjects.some((s) => s.id !== id && same(s.name, name));
  // Primeira cor ainda sem uso; com todas em uso, repete a menos usada.
  const nextColor = () => {
    const uses = COLORS.map((c) => data.subjects.filter((s) => !s.archived && s.color === c).length);
    return COLORS[uses.indexOf(Math.min(...uses))];
  };

  function paint() {
    const on = data.subjects.filter((s) => !s.archived), off = data.subjects.filter((s) => s.archived);
    el.innerHTML = `<div class="head"><h1>Ajustes</h1></div>
      <section class="card"><header><h2>Matérias</h2><p class="muted">O que você estuda. Clique no nome para editar.</p></header>
        <form class="add"><input type="text" name="name" maxlength="60" placeholder="Nova matéria" aria-label="Nova matéria" required><button class="btn primary">Adicionar</button></form>
        <div>${on.map((s) => `<div class="subj" data-id="${esc(s.id)}"><div>
          <button class="sw" data-a="color" style="--c:${esc(s.color)}" aria-label="Mudar a cor de ${esc(s.name)}" aria-expanded="${picking === s.id}"></button>
          <input type="text" maxlength="60" value="${esc(s.name)}" aria-label="Nome da matéria"><button class="link quiet" data-a="off">Arquivar</button></div>
          ${picking === s.id ? `<div class="palette">${COLORS.map((c, i) => `<button class="sw" data-c="${c}" style="--c:${c}" aria-label="${COLOR_NAMES[i]}" aria-pressed="${c === s.color}"></button>`).join('')}</div>` : ''}</div>`).join('')
          || '<p class="muted">Nenhuma matéria ainda.</p>'}</div></section>
      ${off.length ? `<section class="card"><header><h2>Arquivadas</h2><p class="muted">Não aparecem em novas sessões, mas o histórico continua nas estatísticas.</p></header>
        ${off.map((s) => `<div class="subj" data-id="${esc(s.id)}"><div><i class="dot" style="--c:${esc(s.color)}"></i><span>${esc(s.name)}</span><button class="link" data-a="on">Restaurar</button></div></div>`).join('')}</section>` : ''}
      <section class="card" id="goal"></section>
      <section class="card"><header><h2>Conta e dados</h2><p class="muted">${esc(data.user.email)}</p></header>
        <div class="add"><button class="btn" id="export">Exportar dados</button> <button class="btn" id="out">${isDemo ? 'Sair e apagar demonstração' : 'Sair'}</button></div></section>`;

    goalEditor(el.querySelector('#goal'));
    el.querySelector('.add').onsubmit = (e) => {
      e.preventDefault();
      const name = e.target.name.value.trim();
      if (!name) return;
      if (taken(name)) return toast('Essa matéria já está cadastrada.');
      saveSubjects([...data.subjects, { id: uid(), name, color: nextColor(), archived: false }]);
      paint();
      el.querySelector('.add input').focus();
    };
    el.querySelector('#out').onclick = () => auth.signOut();
    el.querySelector('#export').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ subjects: data.subjects, goals: data.goals, sessions: data.sessions }, null, 2)], { type: 'application/json' }));
      a.download = `compasso-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a],[data-c]'), id = b?.closest('[data-id]').dataset.id;
    if (!b) return;
    if (b.dataset.c) { picking = null; change(id, { color: b.dataset.c }); }
    else if (b.dataset.a === 'color') { picking = picking === id ? null : id; paint(); }
    else change(id, { archived: b.dataset.a === 'off' });
  });
  el.addEventListener('change', (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    const name = e.target.value.trim();
    if (!name || taken(name, id)) {
      if (name) toast('Já existe uma matéria com esse nome.');
      e.target.value = data.subjects.find((s) => s.id === id).name;
      return;
    }
    // Sem redesenhar: o clique que tirou o foco do campo ainda precisa chegar ao botão.
    saveSubjects(data.subjects.map((s) => (s.id === id ? { ...s, name } : s)));
  });
  paint();
}

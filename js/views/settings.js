import { data, auth, saveSubjects, isDemo } from '../store.js';
import { dayKey } from '../dates.js';
import { goalEditor } from './goal-editor.js';
import { esc } from '../format.js';
import { SUBJECT_COLORS, dot, toast } from '../ui.js';

const normalize = (name) => name.trim().toLocaleLowerCase('pt-BR');

const isNameTaken = (name, ownId) =>
  data.subjects.some((s) => s.id !== ownId && normalize(s.name) === normalize(name));

/** Primeira cor ainda sem uso; com todas em uso, repete a menos usada. */
function nextColor() {
  const uses = SUBJECT_COLORS.map(
    ({ hex }) => data.subjects.filter((s) => !s.archived && s.color === hex).length,
  );
  return SUBJECT_COLORS[uses.indexOf(Math.min(...uses))].hex;
}

function updateSubject(id, changes) {
  saveSubjects(data.subjects.map((s) => (s.id === id ? { ...s, ...changes } : s)));
}

function exportData() {
  const { subjects, goals, sessions } = data;
  const json = JSON.stringify({ subjects, goals, sessions }, null, 2);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = `compasso-${dayKey(Date.now())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const colorPalette = (selected) => `
  <div class="palette">
    ${SUBJECT_COLORS.map(
      ({ name, hex }) =>
        `<button class="swatch" data-color="${hex}" style="--c:${hex}" aria-label="${name}"
          aria-pressed="${hex === selected}"></button>`,
    ).join('')}
  </div>`;

const activeSubject = ({ id, name, color }, isPicking) => `
  <div class="subject-row" data-id="${esc(id)}">
    <div>
      <button class="swatch" data-action="color" style="--c:${esc(color)}"
        aria-label="Mudar a cor de ${esc(name)}" aria-expanded="${isPicking}"></button>
      <input type="text" maxlength="60" value="${esc(name)}" aria-label="Nome da matéria">
      <button class="link quiet" data-action="archive">Arquivar</button>
    </div>
    ${isPicking ? colorPalette(color) : ''}
  </div>`;

const archivedSubject = (subject) => `
  <div class="subject-row" data-id="${esc(subject.id)}">
    <div>
      ${dot(subject)}<span>${esc(subject.name)}</span>
      <button class="link" data-action="restore">Restaurar</button>
    </div>
  </div>`;

const archivedSection = (subjects) => `
  <section class="card">
    <header>
      <h2>Arquivadas</h2>
      <p class="muted">Não aparecem em novas sessões, mas o histórico continua nas estatísticas.</p>
    </header>
    ${subjects.map(archivedSubject).join('')}
  </section>`;

export default function settings(root) {
  let pickingColorOf = null;

  function paint() {
    const active = data.subjects.filter((s) => !s.archived);
    const archived = data.subjects.filter((s) => s.archived);
    root.innerHTML = `
      <div class="head"><h1>Ajustes</h1></div>
      <section class="card">
        <header>
          <h2>Matérias</h2>
          <p class="muted">O que você estuda. Clique no nome para editar.</p>
        </header>
        <form class="add">
          <input type="text" name="name" maxlength="60" placeholder="Nova matéria"
            aria-label="Nova matéria" required>
          <button class="btn primary">Adicionar</button>
        </form>
        ${
          active.map((s) => activeSubject(s, s.id === pickingColorOf)).join('') ||
          '<p class="muted">Nenhuma matéria ainda.</p>'
        }
      </section>
      ${archived.length ? archivedSection(archived) : ''}
      <section class="card" id="goal"></section>
      <section class="card">
        <header>
          <h2>Conta e dados</h2>
          <p class="muted">${esc(data.user.email)}</p>
        </header>
        <div class="account">
          <button class="btn" id="export">Exportar dados</button>
          <button class="btn" id="out">${isDemo ? 'Sair e apagar demonstração' : 'Sair'}</button>
        </div>
      </section>`;

    goalEditor(root.querySelector('#goal'));
    root.querySelector('.add').addEventListener('submit', addSubject);
    root.querySelector('#export').addEventListener('click', exportData);
    root.querySelector('#out').addEventListener('click', () => auth.signOut());
  }

  function addSubject(e) {
    e.preventDefault();
    const name = e.target.elements.name.value.trim();
    if (!name) return;
    if (isNameTaken(name)) {
      toast('Essa matéria já está cadastrada.');
      return;
    }
    const subject = { id: crypto.randomUUID(), name, color: nextColor(), archived: false };
    saveSubjects([...data.subjects, subject]);
    paint();
    root.querySelector('.add input').focus();
  }

  function rename(id, input) {
    const name = input.value.trim();
    if (name && !isNameTaken(name, id)) {
      // Sem redesenhar: o clique que tirou o foco do campo ainda precisa chegar ao botão.
      updateSubject(id, { name });
      return;
    }
    if (name) toast('Já existe uma matéria com esse nome.');
    input.value = data.subjects.find((s) => s.id === id).name;
  }

  root.addEventListener('click', ({ target }) => {
    const { action, color } = target.dataset;
    if (!action && !color) return;
    const { id } = target.closest('[data-id]').dataset;
    if (action === 'color') {
      pickingColorOf = pickingColorOf === id ? null : id;
    } else if (color) {
      pickingColorOf = null;
      updateSubject(id, { color });
    } else {
      updateSubject(id, { archived: action === 'archive' });
    }
    paint();
  });
  root.addEventListener('change', ({ target }) => {
    const row = target.closest('[data-id]');
    if (row) rename(row.dataset.id, target);
  });
  paint();
}

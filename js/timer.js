// Lógica da sessão de estudos, sem DOM. O tempo vem sempre de timestamps
// (parâmetro `now`), então segue correto com a aba em segundo plano.

/** Intervalo sem sinal da página a partir do qual perguntamos se houve suspensão. */
export const GAP_MS = 5 * 60 * 1000;
/** Recarregar a página em menos tempo que isso não interrompe o cronômetro. */
const RELOAD_MS = 5000;

export class Timer {
  constructor(state) { this.state = state; }

  /** `final`: as questões são informadas só no encerramento; aqui corre apenas o tempo por matéria. */
  static start(subjects, { final = false, now = Date.now() } = {}) {
    return new Timer({
      startedAt: now, final, subjects, active: subjects[0],
      runningSince: now, accumulated: 0, seenAt: now,
      mark: 0,        // tempo ativo em que a questão (ou, no modo final, a matéria) atual começou
      past: {},       // modo final: tempo já fechado de cada matéria
      questions: [],  // { s: matéria, ms: duração, at: tempo ativo ao concluir }
    });
  }

  /** Reabre uma sessão salva. Se a página ficou fechada, pausa no último sinal. */
  static restore(state, now = Date.now()) {
    const t = new Timer(state);
    if (t.running && now - state.seenAt > RELOAD_MS) t.pause(state.seenAt);
    return t;
  }

  get running() { return this.state.runningSince != null; }
  get questions() { return this.state.questions; }

  elapsed(now = Date.now()) {
    const s = this.state;
    return s.accumulated + (this.running ? Math.max(0, now - s.runningSince) : 0);
  }

  current(now = Date.now()) { return this.elapsed(now) - this.state.mark; }

  average() {
    const q = this.questions;
    return q.length ? q.reduce((a, x) => a + x.ms, 0) / q.length : null;
  }

  count(subject) { return this.questions.filter((q) => q.s === subject).length; }

  pause(now = Date.now()) {
    if (!this.running) return;
    this.state.accumulated = this.elapsed(now);
    this.state.runningSince = null;
  }

  resume(now = Date.now()) {
    if (this.running) return;
    this.state.runningSince = this.state.seenAt = now;
  }

  complete(now = Date.now()) {
    if (!this.running || this.state.final) return false;
    this.#push(now);
    return true;
  }

  /** Inclui a questão em andamento ao encerrar, mesmo com o cronômetro pausado. */
  countLast(now = Date.now()) { this.#push(now); }

  #push(now) {
    const s = this.state, at = this.elapsed(now);
    s.questions.push({ s: s.active, ms: at - s.mark, at });
    s.mark = at;
  }

  /** Desfaz a última: o tempo dela volta para a questão em andamento. */
  undo() {
    const q = this.questions.pop();
    if (!q) return false;
    this.state.mark = q.at - q.ms;
    this.state.active = q.s;
    return true;
  }

  switchTo(subject, now = Date.now()) {
    const s = this.state;
    if (!s.subjects.includes(subject)) return false;
    if (s.final) { s.past = this.spent(now); s.mark = this.elapsed(now); }
    s.active = subject;
    return true;
  }

  /** Modo final: tempo ativo em cada matéria escolhida. */
  spent(now = Date.now()) {
    const s = this.state;
    return Object.fromEntries(s.subjects.map((x) => [x, (s.past[x] ?? 0) + (x === s.active ? this.current(now) : 0)]));
  }

  /** Registra que a página está viva; devolve o tamanho da lacuna suspeita, ou 0. */
  tick(now = Date.now()) {
    const gap = this.running ? now - this.state.seenAt : 0;
    this.state.seenAt = now;
    return gap > GAP_MS ? gap : 0;
  }

  /** Remove do tempo ativo um intervalo ocorrido na questão ou matéria em andamento. */
  discount(ms, now = Date.now()) {
    this.state.accumulated -= Math.min(ms, this.current(now));
  }
}

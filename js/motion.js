// Barras e números animam uma vez ao entrar na tela, e não a cada atualização dos dados.
const COUNT_UP_MS = 600;

let entering = true;
window.addEventListener('hashchange', () => {
  entering = true;
});

/** Marca a entrada da tela. Só a primeira chamada após navegar devolve true. */
export function enter(el) {
  const first = entering;
  entering = false;
  el.classList.toggle('enter', first);
  return first;
}

/** Conta de zero até o valor de cada métrica desenhada em `el`. Devolve a função que interrompe. */
export function countUp(el, metrics) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const figures = el.querySelectorAll('.figure');
  const startedAt = performance.now();
  let frame = requestAnimationFrame(function step(time) {
    const progress = Math.min(1, Math.max(0, (time - startedAt) / COUNT_UP_MS));
    const eased = 1 - (1 - progress) ** 3;
    metrics.forEach(({ value, format }, i) => {
      if (value != null) figures[i].textContent = format(value * eased);
    });
    if (progress < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

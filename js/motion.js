// Barras e números animam uma vez ao entrar na tela, e não a cada atualização dos dados.
let entering = true;
window.addEventListener('hashchange', () => { entering = true; });

/** Marca a entrada da tela. Só a primeira chamada após navegar devolve true. */
export function enter(el) {
  const first = entering;
  entering = false;
  el.classList.toggle('enter', first);
  return first;
}

/** `metrics`: [rótulo, valor, formato, ...], na ordem dos `.big-n` de `el`. Devolve a função que interrompe. */
export function countUp(el, metrics) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const out = el.querySelectorAll('.big-n'), t0 = performance.now();
  let id = requestAnimationFrame(function step(t) {
    const k = Math.min(1, Math.max(0, (t - t0) / 600)), ease = 1 - (1 - k) ** 3;
    metrics.forEach(([, v, f], i) => { if (v != null) out[i].textContent = f(k < 1 ? v * ease : v); });
    if (k < 1) id = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(id);
}

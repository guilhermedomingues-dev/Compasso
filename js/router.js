/** "#/corrigir/abc" -> ["corrigir", "abc"] */
export const parseRoute = (hash = location.hash) => hash.replace(/^#\/?/, '').split('/');

/** Abre uma tela. Se ela já estiver aberta, redesenha. */
export function go(path) {
  const hash = `#/${path}`;
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

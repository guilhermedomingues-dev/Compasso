"""Roda os testes em um Chrome ou Chromium sem janela. Uso: python3 tests/rodar.py

Só usa a biblioteca padrão. Para indicar outro navegador: CHROME=/caminho python3 tests/rodar.py
"""
import functools
import html
import http.server
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading

NAVEGADORES = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")


class Silencioso(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    navegador = os.environ.get("CHROME") or next(filter(None, map(shutil.which, NAVEGADORES)), None)
    if not navegador:
        sys.exit("Chrome ou Chromium não encontrado. Defina a variável CHROME.")
    raiz = pathlib.Path(__file__).resolve().parent.parent
    servidor = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Silencioso, directory=str(raiz))
    )
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as perfil:
        pagina = subprocess.run(
            [navegador, "--headless", "--no-sandbox", "--disable-gpu", f"--user-data-dir={perfil}",
             "--virtual-time-budget=10000", "--dump-dom", f"http://127.0.0.1:{servidor.server_port}/tests/"],
            capture_output=True, text=True, timeout=60, check=False,
        ).stdout
    servidor.shutdown()
    for linha in re.findall(r"<li[^>]*>(.*?)</li>", pagina, re.S):
        print(html.unescape(linha))
    resumo = re.search(r'<h1 id="sum">(.*?)</h1>', pagina)
    print("\n" + (resumo.group(1) if resumo else "A página de testes não carregou."))
    sys.exit(0 if "<title>OK</title>" in pagina else 1)


if __name__ == "__main__":
    main()

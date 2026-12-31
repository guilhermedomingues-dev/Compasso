"""Roda os testes em um Chrome ou Chromium sem janela, só com a biblioteca padrão.

Uso: python3 tests/run.py
Para indicar outro navegador: CHROME=/caminho python3 tests/run.py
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

ROOT = pathlib.Path(__file__).resolve().parent.parent
BROWSERS = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def find_browser():
    if "CHROME" in os.environ:
        return os.environ["CHROME"]
    return next(filter(None, map(shutil.which, BROWSERS)), None)


def render_test_page(browser):
    """Abre a página de testes e devolve o HTML depois de executá-la."""
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        result = subprocess.run(
            [
                browser,
                "--headless",
                "--no-sandbox",
                "--disable-gpu",
                f"--user-data-dir={profile}",
                "--virtual-time-budget=10000",
                "--dump-dom",
                f"http://127.0.0.1:{server.server_port}/tests/",
            ],
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
    server.shutdown()
    return result.stdout


def main():
    browser = find_browser()
    if not browser:
        sys.exit("Chrome ou Chromium não encontrado. Defina a variável CHROME.")

    page = render_test_page(browser)
    for item in re.findall(r"<li[^>]*>(.*?)</li>", page, re.S):
        print(html.unescape(item))
    summary = re.search(r'<h1 id="summary">(.*?)</h1>', page)
    print("\n" + (summary.group(1) if summary else "A página de testes não carregou."))
    sys.exit(0 if "<title>OK</title>" in page else 1)


if __name__ == "__main__":
    main()

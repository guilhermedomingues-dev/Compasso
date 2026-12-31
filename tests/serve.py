"""Servidor local sem cache, para o navegador sempre abrir a versão atual.

Uso: python3 tests/serve.py
"""

import functools
import http.server
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8000


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    print(f"Abra http://localhost:{PORT}/?demo (Ctrl+C para parar)", flush=True)
    try:
        http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler).serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

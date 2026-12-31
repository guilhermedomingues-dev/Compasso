"""Servidor local do Compasso, sem cache, para sempre abrir a versão atual. Uso: python3 tests/servidor.py"""
import functools
import http.server
import pathlib


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


raiz = pathlib.Path(__file__).resolve().parent.parent
print("Abra http://localhost:8000/?demo (Ctrl+C para parar)", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", 8000), functools.partial(SemCache, directory=str(raiz))).serve_forever()

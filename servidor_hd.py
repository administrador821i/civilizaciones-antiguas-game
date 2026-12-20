import functools
import http.server
import os
import socket
import threading
import urllib.parse
import webbrowser


class NoCacheCORSHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()


def find_free_port(start_port=8777, max_tries=50):
    for port in range(start_port, start_port + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("No se encontro un puerto libre.")


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    root_dir = os.path.abspath(os.path.join(script_dir, ".."))
    target_rel = "planeta/Tierra-Civilizaciones-Antiguas-3D.html"
    target_abs = os.path.join(root_dir, "planeta", "Tierra-Civilizaciones-Antiguas-3D.html")

    if not os.path.isfile(target_abs):
        print(f"ERROR: No se encontro el archivo:\n  {target_abs}")
        input("Presiona Enter para salir...")
        return

    port = find_free_port(8777)
    handler = functools.partial(NoCacheCORSHandler, directory=root_dir)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)

    url_portal = f"http://127.0.0.1:{port}/index.html"
    url_tierra = f"http://127.0.0.1:{port}/{urllib.parse.quote(target_rel)}"
    url_mundos = f"http://127.0.0.1:{port}/{urllib.parse.quote('planeta/nueva version/Mundos-Habitables.html')}"
    url_zeta   = f"http://127.0.0.1:{port}/{urllib.parse.quote('planeta/nueva version/Zeta-Reticuli-3D.html')}"

    print("====================================================================")
    print(f"  Servidor HD activo en: http://127.0.0.1:{port}")
    print(f"  Carpeta raiz:          {root_dir}")
    print("--------------------------------------------------------------------")
    print(f"  Portal Unificado:      {url_portal}")
    print(f"  Tierra Civilizaciones: {url_tierra}")
    print(f"  Mundos Habitables:     {url_mundos}")
    print(f"  Zeta Reticuli 3D:      {url_zeta}")
    print("====================================================================")
    print("  No cierres esta ventana mientras juegas (Ctrl+C para detener).")
    print()

    threading.Timer(0.4, lambda: webbrowser.open(url_portal)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()

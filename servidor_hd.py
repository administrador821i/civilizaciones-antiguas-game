import functools
import http.server
import mimetypes
import os
import socket
import threading
import webbrowser

mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("model/gltf+json", ".gltf")
mimetypes.add_type("application/javascript", ".js")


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
    root_dir = os.path.dirname(os.path.abspath(__file__))
    entry_abs = os.path.join(root_dir, "index.html")
    if not os.path.isfile(entry_abs):
        print(f"ERROR: No se encontro el archivo:\n  {entry_abs}")
        input("Presiona Enter para salir...")
        return

    port = find_free_port(8777)
    handler = functools.partial(NoCacheCORSHandler, directory=root_dir)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)

    base_url = f"http://127.0.0.1:{port}"
    print("====================================================================")
    print(f"  Servidor HD activo en: {base_url}")
    print(f"  Carpeta raiz:          {root_dir}")
    print("--------------------------------------------------------------------")
    print(f"  Portal Unificado:      {base_url}/index.html")
    print(f"  Tierra Civilizaciones: {base_url}/Tierra-Civilizaciones-Antiguas-3D.html")
    print(f"  Mundos Habitables:     {base_url}/Mundos-Habitables.html")
    print(f"  Zeta Reticuli 3D:      {base_url}/Zeta-Reticuli-3D.html")
    print("====================================================================")
    print("  No cierres esta ventana mientras juegas (Ctrl+C para detener).")
    print()

    threading.Timer(0.4, lambda: webbrowser.open(f"{base_url}/index.html")).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()

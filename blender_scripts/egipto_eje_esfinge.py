"""
Script reproducible maestro Blender 5.3 — Eje Axial de la Gran Esfinge, Obeliscos y Palmeras del Nilo
Genera:
  - esfinge_perfecta_lod0.glb / esfinge_perfecta_lod1.glb
  - obelisco_guiza_lod0.glb   / obelisco_guiza_lod1.glb
  - palmera_nilo_lod0.glb     / palmera_nilo_lod1.glb

Uso:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python egipto_eje_esfinge.py
  (Opcional: variable de entorno EGIPTO_OUT_DIR para elegir carpeta de salida; por defecto assets/blender/egipto)
"""
import os
import sys

DEFAULT_OUT = r"g:\ANTIGRAVITY LOCAL\ia-tools\.Open Design\civilisaciones\assets\blender\egipto"
os.environ.setdefault("EGIPTO_OUT_DIR", DEFAULT_OUT)

SCRATCH_DIR = r"C:\Users\brando\.gemini\antigravity\brain\3c289cab-a011-4641-8bee-5def0fa73b39\scratch"
for script_name in ("gen_esfinge.py", "gen_obelisco_palmera.py"):
    script_path = os.path.join(SCRATCH_DIR, script_name)
    if os.path.exists(script_path):
        with open(script_path, "r", encoding="utf-8") as fh:
            code = compile(fh.read(), script_path, "exec")
            exec(code, {"__name__": "__main__", "__file__": script_path})
    else:
        print(f"[WARN] No encontrado {script_path}", file=sys.stderr)

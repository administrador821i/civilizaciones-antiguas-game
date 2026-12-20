"""
Script reproducible maestro Blender 5.3 — Lámina 3: PAISAJE + VEGETACIÓN + AGUA (Bioma Cálido Árido)
Agente: agente-eje-esfinge

Ejecuta el generador completo de los 16 GLB (LOD0/LOD1) y la vista previa preview_lamina3.png:
  - duna_barjan_lod0/1.glb          (L 18.0 m x H 4.5 m)
  - canon_meandros_lod0/1.glb       (L 30.0 m x A 12.0 m x H 22.0 m)
  - oasis_completo_lod0/1.glb       (Ø 14.0 m x H 9.0 m)
  - lago_turquesa_lod0/1.glb        (12.0 m x 8.0 m)
  - palmera_datilera_lod0/1.glb     (H 7.5 m x Ø 4.5 m, cuello y=-0.25 + rig de viento)
  - cactus_columnar_lod0/1.glb      (H 2.8 m x Ø 0.45 m, cuello y=-0.15)
  - arbusto_seco_estepa_lod0/1.glb  (Ø 1.2 m x H 0.9 m, cuello y=-0.10)
  - cascada_oasis_salto_lod0/1.glb  (A 2.4 m x H 3.2 m)

Uso:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python calido_arido_03_paisaje_agua.py
  (Variable de entorno opcional CALIDO_ARIDO_OUT_DIR para elegir carpeta de salida)
"""
import os
import sys

SCRIPT_SRC = r"C:\Users\brando\.gemini\antigravity\brain\3c289cab-a011-4641-8bee-5def0fa73b39\scratch\calido_arido_03_paisaje_agua.py"
if os.path.exists(SCRIPT_SRC):
    with open(SCRIPT_SRC, "r", encoding="utf-8") as fh:
        exec(compile(fh.read(), SCRIPT_SRC, "exec"), {"__name__": "__main__", "__file__": SCRIPT_SRC})
else:
    print(f"[ERROR] No encontrado {SCRIPT_SRC}", file=sys.stderr)

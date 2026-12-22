"""Wrapper script to reproduce Ancient Egypt Polychrome Pylon & Colossi GLBs in Blender 5.3.
Run:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python egipto_pilono_colosos.py -- "../assets/blender/egipto"
"""
import os
import sys

# Ensure scratch generator module path is available or run standalone
_SCRATCH = r"C:\Users\brando\.gemini\antigravity\brain\575fff35-18e9-44bc-a744-501f30cd95ef\scratch"
if _SCRATCH not in sys.path:
    sys.path.insert(0, _SCRATCH)

import generate_pilono_colosos as gen

if __name__ == "__main__":
    if "--" not in sys.argv:
        gen.OUT_DIR = os.path.normpath(
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "blender", "egipto")
        )
        os.makedirs(gen.OUT_DIR, exist_ok=True)
    gen.main()

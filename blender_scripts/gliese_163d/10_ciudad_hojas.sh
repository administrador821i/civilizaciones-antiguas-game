#!/bin/bash
# Renders de comprobación de cada GLB (encuadre que llena el cuadro). Uso: 10_ciudad_hojas.sh carpeta_glb carpeta_png [nombre ...]
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
PY="${PY:-python}"
GLB="$1"; OUT="$2"; shift 2
mkdir -p "$OUT"
# nombre:altura_m:distancia_m
LISTA=(cupula_grande:16:60 cupula:13:52 torre_a:96:190 torre_b:74:150 torre_c:58:120 bloque_a:24:60
       bloque_b:17:48 torre_control:42:95 modulo_a:7:40 modulo_b:7:44 pasarela:5:30 trinchera:14:55
       torre_ventilacion:60:130 estacion_orugas:9:40 puente:8:60 plataforma:1:20 barrio:20:70 ascensor:700:1500)
for par in "${LISTA[@]}"; do
  n="${par%%:*}"; r="${par#*:}"; h="${r%%:*}"; d="${r#*:}"
  if [ $# -gt 0 ] && [[ ! " $* " =~ " $n " ]]; then continue; fi
  [ -f "$GLB/$n.glb" ] || { echo "falta $n"; continue; }
  # cámara: 3/4 desde delante, objetivo a media altura
  cx=$(python3 -c "print(round($d*0.30,2))"); cz=$(python3 -c "print(round(-$d*0.95,2))")
  cy=$(python3 -c "print(round($h*0.45+ 1.0,2))"); ty=$(python3 -c "print(round($h*0.5,2))")
  "$PY" "$HERE/10_ciudad_render.py" -- "$GLB/$n.glb" "$OUT/$n.png" $cx $cy $cz 0 $ty 0 35 560 2>&1 | grep -E "RENDER|Error|Traceback" | head -2
done

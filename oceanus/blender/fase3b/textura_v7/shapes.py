# Contornos medidos a ojo sobre el panel superior de comparacion_leviatan_v6.png (900 px de ancho)
LOMO = [(20,95),(80,68),(160,45),(250,37),(350,36),(430,40),(480,48),(540,60),(600,75),(650,90),(700,113),(725,128)]
VIENTRE = [(18,115),(40,140),(90,185),(150,212),(220,225),(300,226),(370,215),(430,200),(490,178),(540,160),(600,148),(660,145),(710,146)]
# aletas: polígonos a mano en el mismo panel
FINS = {
 "dorsal":   [(440,48),(470,30),(505,14),(530,30),(545,52),(500,56)],
 "pectoral": [(255,128),(300,140),(360,200),(420,262),(446,300),(428,302),(380,250),(330,215),(275,190),(240,160)],
 "ventral":  [(478,160),(540,175),(590,192),(555,198),(520,190),(490,180)],
 "cola_sup": [(680,126),(790,116),(822,112),(790,138),(720,152)],
 "cola_inf": [(680,146),(770,172),(850,212),(886,228),(850,218),(790,205),(720,168)],
}
PANEL_SCALE = 900/595.0          # panel -> recorte de la lámina 08 (595x205)
MODEL_X0, PX0, PXS = -14.0, 18.0, 28.06   # model_x = -14 + (px-18)/28.06
Z0_PY, PZS = 131.0, 28.8                   # z = (131 - py)/28.8
def panel_to_model(px, py):
    return (MODEL_X0 + (px-PX0)/PXS, (Z0_PY-py)/PZS)
def curve_at(curve, px):
    pts = sorted(curve)
    if px <= pts[0][0]: return pts[0][1]
    for (x0,y0),(x1,y1) in zip(pts, pts[1:]):
        if x0 <= px <= x1: return y0 + (y1-y0)*(px-x0)/(x1-x0)
    return pts[-1][1]

"""Materiales de comprobación para renders de la ciudad de Gliese 163 d.
Usa las texturas reales de assets/blender/gliese_163d (panel, hormigon, metal, nieve, jardin, fachada...) por
nombre de material: color de textura * oclusión (COLOR_0.R) con nieve (COLOR_0.B) mezclada a blanco.
El motor del juego monta sus propios materiales; esto solo sirve para revisar la forma y el color."""
import bpy, os

TEX_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'blender', 'gliese_163d')
TEX = {'panel', 'hormigon', 'metal', 'metal_osc', 'nieve', 'roca', 'hielo', 'corteza', 'jardin', 'fachada'}
COLOR_PLANO = {  # respaldo cuando no hay textura
    'conifera': (.10, .24, .14), 'escarcha': (.80, .86, .92), 'vidrio': (.55, .75, .90),
    'ventana': (1.0, .72, .38), 'luz': (1.0, .80, .52), 'luz_azul': (.35, .65, 1.0), 'naranja': (.92, .47, .14)}
EMI = {'ventana': (1.0, .66, .35, 1.6), 'luz': (1.0, .80, .52, 9.0), 'luz_azul': (.35, .65, 1.0, 9.0)}


def _img(nt, ruta, x, y, color=True):
    n = nt.nodes.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(os.path.abspath(ruta), check_existing=True)
    n.image.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    n.location = (x, y)
    uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; uv.location = (x - 200, y)
    nt.links.new(uv.outputs['UV'], n.inputs['Vector'])
    return n


def monta(mat, base):
    mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(at.outputs['Color'], sep.inputs[0])
    ao = nt.nodes.new('ShaderNodeCombineColor')
    for k in range(3): nt.links.new(sep.outputs[0], ao.inputs[k])
    if base in TEX and os.path.exists(os.path.join(TEX_DIR, base + '.webp')):
        t = _img(nt, os.path.join(TEX_DIR, base + '.webp'), -400, 300)
        base_col = t.outputs['Color']
    else:
        rgb = nt.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*COLOR_PLANO.get(base, (.8, .8, .8)), 1)
        base_col = rgb.outputs[0]
    mul = nt.nodes.new('ShaderNodeMixRGB'); mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
    nt.links.new(base_col, mul.inputs[1]); nt.links.new(ao.outputs[0], mul.inputs[2])
    nv = nt.nodes.new('ShaderNodeMixRGB'); nv.blend_type = 'MIX'
    nt.links.new(sep.outputs[2], nv.inputs[0]); nt.links.new(mul.outputs[0], nv.inputs[1])
    nv.inputs[2].default_value = (.92, .95, 1.0, 1); nt.links.new(nv.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .5
    if base == 'metal' or base == 'metal_osc':
        bsdf.inputs['Metallic'].default_value = .35; bsdf.inputs['Roughness'].default_value = .35
    if base == 'vidrio':
        bsdf.inputs['Transmission Weight'].default_value = .93; bsdf.inputs['Roughness'].default_value = .04; bsdf.inputs['IOR'].default_value = 1.45
    if base == 'fachada':
        bsdf.inputs['Metallic'].default_value = .35; bsdf.inputs['Roughness'].default_value = .25
        e = _img(nt, os.path.join(TEX_DIR, 'fachada_e.webp'), -400, -200)
        nt.links.new(e.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.2
    if base in EMI:
        r, g, b, s_ = EMI[base]
        bsdf.inputs['Emission Color'].default_value = (r, g, b, 1); bsdf.inputs['Emission Strength'].default_value = s_
    if base == 'jardin':   # hojas recortadas por el alfa del atlas
        nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
        mat.surface_render_method = 'DITHERED'

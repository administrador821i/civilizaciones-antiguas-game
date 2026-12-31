# textura preparada en prep_tex.py (2048²): color con alfa y máscara de brillo
img_col = bpy.data.images.load(f"{OUT}/lev_color_v7.png")
img_gl = bpy.data.images.load(f"{OUT}/lev_glow_v7.png")
# material: color de la lámina donde hay pintura; procedural donde no (vientre blanco, fondo)
mat = bpy.data.materials.new("M_Leviatan_v7"); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
uvn = nt.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "UVMap"
tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img_col; tc.interpolation = 'Linear'
tg = nt.nodes.new("ShaderNodeTexImage"); tg.image = img_gl
proc = nt.nodes.new("ShaderNodeRGB"); proc.outputs[0].default_value = (0.20, 0.27, 0.34, 1)
mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'
nt.links.new(uvn.outputs["UV"], tc.inputs["Vector"]); nt.links.new(uvn.outputs["UV"], tg.inputs["Vector"])
nt.links.new(tc.outputs["Alpha"], mix.inputs["Factor"])
nt.links.new(proc.outputs[0], mix.inputs[6]); nt.links.new(tc.outputs["Color"], mix.inputs[7])
# lomo y vientre vistos desde arriba o abajo: mezcla hacia color liso (sin rayas de proyección)
geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(geo.outputs["Normal"], sep.inputs[0])
ab = nt.nodes.new("ShaderNodeMath"); ab.operation = 'ABSOLUTE'; nt.links.new(sep.outputs["Z"], ab.inputs[0])
mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = 0.55; mr.inputs["From Max"].default_value = 0.9
nt.links.new(ab.outputs[0], mr.inputs["Value"])
flat = nt.nodes.new("ShaderNodeRGB"); flat.outputs[0].default_value = (0.42, 0.50, 0.56, 1)
mix2 = nt.nodes.new("ShaderNodeMix"); mix2.data_type = 'RGBA'
nt.links.new(mr.outputs[0], mix2.inputs["Factor"])
nt.links.new(mix.outputs[2], mix2.inputs[6]); nt.links.new(flat.outputs[0], mix2.inputs[7])
nt.links.new(mix2.outputs[2], bsdf.inputs["Base Color"])
mult = nt.nodes.new("ShaderNodeMath"); mult.operation = 'MULTIPLY'; mult.inputs[1].default_value = 4.0
nt.links.new(tg.outputs["Color"], mult.inputs[0]); nt.links.new(mult.outputs[0], bsdf.inputs["Emission Strength"])
bsdf.inputs["Emission Color"].default_value = (0.0, 0.9, 1.0, 1); bsdf.inputs["Roughness"].default_value = 0.4
mesh.materials.append(mat)
print("LEV4_VERTS", len(mesh.vertices), "DIMS", tuple(round(c,2) for c in obj.dimensions), flush=True)


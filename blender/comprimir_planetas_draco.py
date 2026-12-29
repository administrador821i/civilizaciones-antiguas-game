import bpy
import os
import json

DIRECTORIO_ENTRADA = os.path.join(os.getcwd(), "assets", "planetas")
DIRECTORIO_SALIDA = os.path.join(os.getcwd(), "assets", "planetas_draco")

PLANETAS = [
    "sol.glb", "mercurio.glb", "venus.glb", "tierra.glb", "luna.glb",
    "marte.glb", "jupiter.glb", "saturno.glb", "urano.glb", "neptuno.glb", "pluton.glb"
]


def limpiar_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def calcular_radio_cuerpo(nombre):
    """Radio de la esfera del astro: sin anillos, nubes ni desplazamiento orbital."""
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.name.lower() == nombre:
            return round(max(v.co.length for v in obj.data.vertices) * max(obj.scale), 5)
    raise RuntimeError(f"No hay ninguna malla llamada '{nombre}'")


def optimizar_y_exportar(nombre_archivo):
    ruta_origen = os.path.join(DIRECTORIO_ENTRADA, nombre_archivo)
    if not os.path.exists(ruta_origen):
        print(f"[OMITIDO] No encontrado: {ruta_origen}")
        return None

    limpiar_escena()
    bpy.ops.import_scene.gltf(filepath=ruta_origen)

    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

    radio = calcular_radio_cuerpo(nombre_archivo.replace(".glb", ""))
    ruta_destino = os.path.join(DIRECTORIO_SALIDA, nombre_archivo)

    bpy.ops.export_scene.gltf(
        filepath=ruta_destino,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
        export_extras=True,
        export_materials="EXPORT",
        export_image_format="WEBP",  # el peso está en las texturas, no en la malla
        export_image_quality=85,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_generic_quantization=12,
    )

    peso_antes = os.path.getsize(ruta_origen)
    peso_despues = os.path.getsize(ruta_destino)
    ahorro = round((1.0 - (peso_despues / max(peso_antes, 1))) * 100.0, 1)

    print(f"[OK] {nombre_archivo}: {peso_antes // 1024} KB -> {peso_despues // 1024} KB (-{ahorro}%)")
    return {
        "archivo": f"assets/planetas_draco/{nombre_archivo}",
        "radioOriginal": radio,
        "bytesOriginal": peso_antes,
        "bytesDraco": peso_despues,
        "ahorroPorcentaje": ahorro
    }


if __name__ == "__main__":
    os.makedirs(DIRECTORIO_SALIDA, exist_ok=True)
    manifiesto = {}

    for archivo in PLANETAS:
        clave = archivo.replace(".glb", "")
        datos = optimizar_y_exportar(archivo)
        if datos:
            manifiesto[clave] = datos

    ruta_manifiesto = os.path.join(DIRECTORIO_SALIDA, "manifiesto_planetas.json")
    with open(ruta_manifiesto, "w", encoding="utf-8") as f:
        json.dump(manifiesto, f, indent=2, ensure_ascii=False)

    print(f"[OK] Manifiesto generado en: {ruta_manifiesto}")

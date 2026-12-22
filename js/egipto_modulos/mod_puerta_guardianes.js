/**
 * Módulo Antiguo Egipto (Guiza en estado perfecto):
 *   Puerta Monumental de Guardianes + Gran Sala Hipóstila de Columnas Estriadas
 * Agente: agente-guardianes
 *
 * Zona asignada (Contrato de Coordenadas Maestro):
 *   - Sector Central-Este: x ∈ [18, 48], z ∈ [-18, 18], suelo y = 0
 *   - Pasillo central COMPLETAMENTE DESPEJADO: z ∈ [-5.0, 5.0] (abierto al cielo)
 *   - Puerta Monumental de Guardianes en (20, 0, 0) (machones en z = ±6.45, cara interna |z| >= 5.15)
 *   - 16 Columnas Monumentales Estriadas (4×4) en x = [26, 32, 38, 44], z = [±6.2, ±11.6]
 */
(function () {
  "use strict";

  window.EgyptModules = window.EgyptModules || {};

  var ZONE_BOUNDS = {
    xMin: 18.0,
    xMax: 48.0,
    zMin: -18.0,
    zMax: 18.0,
    corridorClearZ: 5.0,
  };

  var GATE_POS = { x: 20.0, z: 0.0 };
  var HYPOSTYLE_X = [26.0, 32.0, 38.0, 44.0];
  var HYPOSTYLE_Z = [-11.6, -6.2, 6.2, 11.6];

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function normalizeBase(path) {
    if (!path) return "assets/blender/egipto/";
    return path.endsWith("/") ? path : path + "/";
  }

  var _cachedGuardianStoneTex = null;
  function enableShadows(obj, THREE) {
    if (!obj) return;
    var T = THREE || (window.GameAPI && window.GameAPI.THREE) || window.THREE;
    if (T && !_cachedGuardianStoneTex) {
      _cachedGuardianStoneTex = makeProceduralStoneTexture(T, 91);
    }
    obj.traverse(function (child) {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          var mats = Array.isArray(child.material) ? child.material : [child.material];
          for (var i = 0; i < mats.length; i++) {
            var m = mats[i];
            if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
              m.envMapIntensity = 0.85;
              m.metalness = 0.04;
              m.metalnessMap = null;
              m.roughness = 0.78;
              m.roughnessMap = null;
              m.color.setHex(0xe4cea5);
              m.map = _cachedGuardianStoneTex || null;
              m.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  function makeProceduralStoneTexture(THREE, seed) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");

    ctx.fillStyle = "#d8c097";
    ctx.fillRect(0, 0, size, size);

    var rows = 8;
    var cols = 4;
    var rh = size / rows;
    var cw = size / cols;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * (cw * 0.5);
      for (var c = -1; c <= cols; c++) {
        var n = Math.sin((r * 31.7 + c * 17.3 + seed) * 12.9898) * 43758.5453;
        var f = n - Math.floor(n);
        var v = Math.floor(196 + f * 28);
        ctx.fillStyle = "rgb(" + v + "," + Math.floor(v * 0.87) + "," + Math.floor(v * 0.67) + ")";
        ctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 2);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildPavingAndStylobates(THREE, group, getHeightAt) {
    var stoneTex = makeProceduralStoneTexture(THREE, 41);
    var paveMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xdcc59e,
      roughness: 0.84,
      metalness: 0.02,
    });

    var stylobateMat = new THREE.MeshStandardMaterial({
      color: 0xcfb487,
      roughness: 0.80,
      metalness: 0.04,
    });

    // Ceremonial central avenue flagstones (flush y = 0.02, x in [18, 48], z in [-5.0, 5.0])
    var aveGeo = new THREE.BoxGeometry(30.0, 0.04, 10.0);
    var aveMesh = new THREE.Mesh(aveGeo, paveMat);
    var aveY = safeHeight(getHeightAt, 33.0, 0.0);
    aveMesh.position.set(33.0, aveY + 0.015, 0.0);
    aveMesh.receiveShadow = true;
    aveMesh.name = "Avenida_Guardianes_Pavimento";
    group.add(aveMesh);

    // Side stylobate platforms under North & South hypostyle column rows (|z| in [5.05, 13.0])
    var sideGeo = new THREE.BoxGeometry(22.0, 0.06, 7.9);
    for (var s = -1; s <= 1; s += 2) {
      var stylo = new THREE.Mesh(sideGeo, stylobateMat);
      var sy = safeHeight(getHeightAt, 35.0, s * 9.0);
      stylo.position.set(35.0, sy + 0.025, s * 9.0);
      stylo.receiveShadow = true;
      stylo.name = s > 0 ? "Estilobato_Hipostila_Sur" : "Estilobato_Hipostila_Norte";
      group.add(stylo);
    }
  }

  function buildFallbackGate(THREE) {
    var g = new THREE.Group();
    g.name = "Puerta_Guardianes_Fallback";
    var mat = new THREE.MeshStandardMaterial({ color: 0xd7bf96, roughness: 0.82 });
    var pierGeo = new THREE.BoxGeometry(3.6, 13.6, 2.5);
    var plinthGeo = new THREE.BoxGeometry(4.5, 2.0, 2.65);
    for (var side = -1; side <= 1; side += 2) {
      var plinth = new THREE.Mesh(plinthGeo, mat);
      plinth.position.set(0.25, 1.0, side * 6.45);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      g.add(plinth);

      var pier = new THREE.Mesh(pierGeo, mat);
      pier.position.set(-0.2, 8.8, side * 6.45);
      pier.castShadow = true;
      pier.receiveShadow = true;
      g.add(pier);
    }
    return g;
  }

  function buildFallbackColumn(THREE) {
    var g = new THREE.Group();
    g.name = "Columna_Estriada_Fallback";
    var mat = new THREE.MeshStandardMaterial({ color: 0xdec8a2, roughness: 0.76 });
    var base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 2.0), mat);
    base.position.y = 0.225;
    g.add(base);

    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 9.6, 16), mat);
    shaft.position.y = 5.25;
    g.add(shaft);

    var cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 1.1), mat);
    cap.position.y = 11.4;
    g.add(cap);

    enableShadows(g);
    return g;
  }

  function loadGLB(loader, url) {
    return new Promise(function (resolve, reject) {
      if (!loader) {
        reject(new Error("GLTFLoader no disponible"));
        return;
      }
      loader.load(
        url,
        function (gltf) {
          var sceneObj = gltf.scene || (gltf.scenes && gltf.scenes[0]);
          if (!sceneObj) {
            reject(new Error("GLB sin escena: " + url));
            return;
          }
          enableShadows(sceneObj);
          resolve(sceneObj);
        },
        undefined,
        function (err) {
          reject(err || new Error("Error cargando GLB: " + url));
        }
      );
    });
  }

  function buildCeremonialBraziers(THREE, group, getHeightAt) {
    var bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x8b6b3a,
      roughness: 0.42,
      metalness: 0.72,
    });
    var emberMat = new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      emissive: 0xff5a12,
      emissiveIntensity: 2.2,
      roughness: 0.35,
    });

    var positions = [
      [23.2, -5.55],
      [23.2, 5.55],
      [46.2, -5.55],
      [46.2, 5.55],
    ];
    var embers = [];

    for (var i = 0; i < positions.length; i++) {
      var bx = positions[i][0];
      var bz = positions[i][1];
      var by = safeHeight(getHeightAt, bx, bz);

      var bGroup = new THREE.Group();
      bGroup.position.set(bx, by, bz);

      var ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.15, 10), bronzeMat);
      ped.position.y = 0.575;
      ped.castShadow = true;
      bGroup.add(ped);

      var bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.22, 0.35, 12), bronzeMat);
      bowl.position.y = 1.32;
      bowl.castShadow = true;
      bGroup.add(bowl);

      var ember = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), emberMat);
      ember.scale.set(1.0, 0.48, 1.0);
      ember.position.y = 1.46;
      bGroup.add(ember);
      embers.push(ember);

      group.add(bGroup);
    }

    return embers;
  }

  /**
   * Construye la Puerta Monumental de Guardianes (x=20, z=0) y las 16 Columnas
   * Monumentales Estriadas de la Gran Sala Hipóstila (x=26,32,38,44; z=±6.2, ±11.6).
   *
   * @param {THREE.Object3D} root - Grupo contenedor de Antiguo Egipto
   * @param {Object} ctx - Contexto compartido { THREE, gltfLoader, getHeightAt, assetBase, lodDistance }
   */
  window.EgyptModules.buildGuardianGateAndColumns = function (root, ctx) {
    ctx = ctx || {};
    var THREE = ctx.THREE || window.THREE;
    if (!THREE) {
      console.error("[mod_puerta_guardianes] THREE no disponible en ctx ni en window.");
      return null;
    }

    var getHeightAt = ctx.getHeightAt || function () { return 0; };
    var assetBase = normalizeBase(ctx.assetBase || ctx.glbBasePath || "assets/blender/egipto/");
    var lodDistance = Number.isFinite(ctx.lodDistance) ? ctx.lodDistance : 55;

    var loader = ctx.gltfLoader || null;
    if (!loader) {
      if (typeof THREE.GLTFLoader === "function") {
        loader = new THREE.GLTFLoader();
      } else if (typeof window.GLTFLoader === "function") {
        loader = new window.GLTFLoader();
      }
    }

    var sectionGroup = new THREE.Group();
    sectionGroup.name = "Egipto_PuertaGuardianes_SalaHipostila";
    if (root && typeof root.add === "function") {
      root.add(sectionGroup);
    }

    // Pavimento ceremonial y estilobatos laterales (siempre en suelo y=0)
    buildPavingAndStylobates(THREE, sectionGroup, getHeightAt);
    var embers = buildCeremonialBraziers(THREE, sectionGroup, getHeightAt);

    // Contenedores LOD
    var gateLOD = new THREE.LOD();
    gateLOD.name = "LOD_Puerta_Guardianes";
    var gateY = safeHeight(getHeightAt, GATE_POS.x, GATE_POS.z);
    gateLOD.position.set(GATE_POS.x, gateY, GATE_POS.z);
    sectionGroup.add(gateLOD);

    var hypostyleGroup = new THREE.Group();
    hypostyleGroup.name = "Gran_Sala_Hipostila_Columnas";
    sectionGroup.add(hypostyleGroup);

    // 1. Cargar Puerta Monumental de Guardianes (LOD0 + LOD1)
    var gatePromise = Promise.all([
      loadGLB(loader, assetBase + "puerta_guardianes_lod0.glb"),
      loadGLB(loader, assetBase + "puerta_guardianes_lod1.glb").catch(function () { return null; }),
    ])
      .then(function (models) {
        var lod0 = models[0];
        var lod1 = models[1];
        gateLOD.addLevel(lod0, 0);
        if (lod1) {
          gateLOD.addLevel(lod1, lodDistance);
        }
        return { loaded: true, asset: "puerta_guardianes" };
      })
      .catch(function (err) {
        console.warn("[mod_puerta_guardianes] Usando fallback procedural para Puerta de Guardianes:", err && err.message);
        gateLOD.addLevel(buildFallbackGate(THREE), 0);
        return { loaded: false, asset: "puerta_guardianes" };
      });

    // 2. Cargar Columna Maestra Estriada (LOD0 + LOD1) y repetirla en las 16 posiciones hipóstilas
    var columnsPromise = Promise.all([
      loadGLB(loader, assetBase + "columna_estriada_lod0.glb"),
      loadGLB(loader, assetBase + "columna_estriada_lod1.glb").catch(function () { return null; }),
    ])
      .then(function (models) {
        var masterLod0 = models[0];
        var masterLod1 = models[1];

        for (var ix = 0; ix < HYPOSTYLE_X.length; ix++) {
          for (var iz = 0; iz < HYPOSTYLE_Z.length; iz++) {
            var cx = HYPOSTYLE_X[ix];
            var cz = HYPOSTYLE_Z[iz];
            var cy = safeHeight(getHeightAt, cx, cz);

            var colLOD = new THREE.LOD();
            colLOD.name = "LOD_Columna_" + ix + "_" + iz;
            colLOD.position.set(cx, cy, cz);

            // Clona compartiendo geometrías y materiales en GPU para máximo rendimiento
            colLOD.addLevel(masterLod0.clone(true), 0);
            if (masterLod1) {
              colLOD.addLevel(masterLod1.clone(true), lodDistance);
            }
            hypostyleGroup.add(colLOD);
          }
        }
        return { loaded: true, asset: "columna_estriada", count: HYPOSTYLE_X.length * HYPOSTYLE_Z.length };
      })
      .catch(function (err) {
        console.warn("[mod_puerta_guardianes] Usando fallback procedural para Columnas Estriadas:", err && err.message);
        var fallbackMaster = buildFallbackColumn(THREE);
        for (var ix = 0; ix < HYPOSTYLE_X.length; ix++) {
          for (var iz = 0; iz < HYPOSTYLE_Z.length; iz++) {
            var cx = HYPOSTYLE_X[ix];
            var cz = HYPOSTYLE_Z[iz];
            var cy = safeHeight(getHeightAt, cx, cz);
            var clone = fallbackMaster.clone(true);
            clone.position.set(cx, cy, cz);
            hypostyleGroup.add(clone);
          }
        }
        return { loaded: false, asset: "columna_estriada", count: HYPOSTYLE_X.length * HYPOSTYLE_Z.length };
      });

    // Animación sutil opcional de braseros ceremoniales (sin interferir con otros módulos)
    var updateFn = function (elapsed) {
      if (!embers.length) return;
      var pulse = 1.9 + 0.45 * Math.sin(elapsed * 4.2);
      embers[0].material.emissiveIntensity = pulse;
    };
    sectionGroup.userData.update = updateFn;

    if (ctx.registerUpdate && typeof ctx.registerUpdate === "function") {
      ctx.registerUpdate(updateFn);
    }

    return {
      group: sectionGroup,
      bounds: ZONE_BOUNDS,
      ready: Promise.all([gatePromise, columnsPromise]),
      update: updateFn,
    };
  };
})();

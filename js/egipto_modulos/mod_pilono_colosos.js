/**
 * Modulo: Gran Pilono Policromado de Entrada y 4 Colosos Pintados de Faraon
 * Zona asignada (Contrato de Coordenadas Maestro):
 *   - Este = +X (hacia Obeliscos y Nilo), Oeste = -X (hacia Piramides), suelo y = 0
 *   - Gran Pilono en (55, 0, 0), mirando a +X, paso central despejado z in [-4.8, 4.8], h >= 10 m
 *   - 2 Colosos Sedentes en (60.2, 0, +-4.6), mirando a +X
 *   - 2 Colosos de Pie en (60.2, 0, +-11.2), mirando a +X
 *
 * Activos Blender 5.3 GLB (LOD0 + LOD1) en assets/blender/egipto/:
 *   - pilono_policromado_lod0.glb / pilono_policromado_lod1.glb
 *   - coloso_sentado_lod0.glb     / coloso_sentado_lod1.glb
 *   - coloso_pie_lod0.glb         / coloso_pie_lod1.glb
 */
(function () {
  "use strict";

  window.EgyptModules = window.EgyptModules || {};

  function resolveBasePath(ctx) {
    var base =
      (ctx && (ctx.assetBasePath || ctx.blenderBasePath || ctx.egyptAssetsPath)) ||
      "assets/blender/egipto/";
    if (base.charAt(base.length - 1) !== "/") base += "/";
    return base;
  }

  function resolveGroundY(ctx, x, z) {
    if (ctx && typeof ctx.getHeightAt === "function") {
      var h = ctx.getHeightAt(x, z);
      if (Number.isFinite(h)) return h;
    }
    return 0;
  }

  function resolveLoader(THREE, ctx) {
    if (ctx && ctx.gltfLoader) return ctx.gltfLoader;
    if (ctx && ctx.loader && typeof ctx.loader.load === "function") return ctx.loader;
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function configureLoadedScene(scene, opts) {
    var castShadow = opts.castShadow !== false;
    var receiveShadow = opts.receiveShadow !== false;
    var maxAniso = opts.maxAnisotropy || 4;

    scene.traverse(function (node) {
      if (!node.isMesh) return;
      node.castShadow = castShadow;
      node.receiveShadow = receiveShadow;
      node.frustumCulled = true;
      var mats = Array.isArray(node.material) ? node.material : [node.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (!m) continue;
        if (m.map) m.map.anisotropy = Math.min(maxAniso, 8);
        if (m.normalMap) m.normalMap.anisotropy = Math.min(maxAniso, 8);
      }
    });
    return scene;
  }

  function loadGLB(loader, url) {
    return new Promise(function (resolve, reject) {
      loader.load(
        url,
        function (gltf) {
          resolve(gltf.scene || (gltf.scenes && gltf.scenes[0]));
        },
        undefined,
        function (err) {
          reject(err);
        }
      );
    });
  }

  function buildLODNode(THREE, lod0Scene, lod1Scene, switchDistance, name) {
    var lod = new THREE.LOD();
    lod.name = name;
    lod.autoUpdate = true;
    if (lod0Scene) lod.addLevel(lod0Scene, 0);
    if (lod1Scene) lod.addLevel(lod1Scene, switchDistance);
    return lod;
  }

  /**
   * Construye e inserta el Gran Pilono Policromado y los 4 Colosos Pintados en `root`.
   * @param {THREE.Object3D} root - Grupo contenedor de la escena de Egipto
   * @param {Object} [ctx] - Contexto compartido ({ THREE, gltfLoader, assetBasePath, getHeightAt, renderer, ... })
   */
  window.EgyptModules.buildPolychromePylon = function (root, ctx) {
    ctx = ctx || {};
    var THREE = ctx.THREE || window.THREE;
    if (!THREE) {
      console.error("[mod_pilono_colosos] THREE no esta disponible en ctx ni en window.");
      return null;
    }

    var group = new THREE.Group();
    group.name = "Egypt_PolychromePylon_And_Colossi";
    if (root && typeof root.add === "function") {
      root.add(group);
    }

    var basePath = resolveBasePath(ctx);
    var loader = resolveLoader(THREE, ctx);
    var maxAniso =
      ctx.renderer && ctx.renderer.capabilities && typeof ctx.renderer.capabilities.getMaxAnisotropy === "function"
        ? ctx.renderer.capabilities.getMaxAnisotropy()
        : 4;
    var meshOpts = {
      castShadow: ctx.castShadow !== false,
      receiveShadow: ctx.receiveShadow !== false,
      maxAnisotropy: maxAniso,
    };

    var pylonDist = (ctx.lodDistances && ctx.lodDistances.pylon) || 90;
    var colossusDist = (ctx.lodDistances && ctx.lodDistances.colossus) || 68;

    var assetUrls = {
      pylonLod0: basePath + "pilono_policromado_lod0.glb",
      pylonLod1: basePath + "pilono_policromado_lod1.glb",
      seatedLod0: basePath + "coloso_sentado_lod0.glb",
      seatedLod1: basePath + "coloso_sentado_lod1.glb",
      standingLod0: basePath + "coloso_pie_lod0.glb",
      standingLod1: basePath + "coloso_pie_lod1.glb",
    };

    // Sub-grupos posicionados segun el Contrato de Coordenadas Maestro
    var pylonAnchor = new THREE.Group();
    pylonAnchor.name = "Gran_Pilono_Policromado";
    pylonAnchor.position.set(55.0, resolveGroundY(ctx, 55.0, 0.0), 0.0);
    group.add(pylonAnchor);

    var seatedPositions = [
      { name: "Coloso_Sedente_Norte", x: 60.2, z: -4.6 },
      { name: "Coloso_Sedente_Sur", x: 60.2, z: +4.6 },
    ];
    var standingPositions = [
      { name: "Coloso_Pie_Norte", x: 60.2, z: -11.2 },
      { name: "Coloso_Pie_Sur", x: 60.2, z: +11.2 },
    ];

    var readyPromise = Promise.resolve();

    if (!loader) {
      console.warn("[mod_pilono_colosos] THREE.GLTFLoader no disponible; no se pudieron cargar los GLB.");
    } else {
      // 1. Cargar Gran Pilono (LOD0 + LOD1)
      var pPylon = Promise.all([
        loadGLB(loader, assetUrls.pylonLod0).catch(function (e) {
          console.warn("[mod_pilono_colosos] Error cargando " + assetUrls.pylonLod0, e);
          return null;
        }),
        loadGLB(loader, assetUrls.pylonLod1).catch(function (e) {
          console.warn("[mod_pilono_colosos] Error cargando " + assetUrls.pylonLod1, e);
          return null;
        }),
      ]).then(function (pair) {
        var s0 = pair[0] ? configureLoadedScene(pair[0], meshOpts) : null;
        var s1 = pair[1] ? configureLoadedScene(pair[1], meshOpts) : null;
        if (!s0 && !s1) return;
        var lod = buildLODNode(THREE, s0 || s1, s1, pylonDist, "LOD_Pilono_Policromado");
        pylonAnchor.add(lod);

        // Guardar referencias de los banderines para suave balanceo con el viento
        var pennants = [];
        lod.traverse(function (obj) {
          if (obj.isMesh && obj.name && obj.name.indexOf("Mast_Pennant_") === 0) {
            pennants.push({
              mesh: obj,
              baseRotY: obj.rotation.y,
              phase: pennants.length * 1.35,
            });
          }
        });
        if (pennants.length > 0) {
          group.userData._pennants = pennants;
        }
      });

      // 2. Cargar Coloso Sedente (LOD0 + LOD1) y repetir simetricamente en z = +-4.6
      var pSeated = Promise.all([
        loadGLB(loader, assetUrls.seatedLod0).catch(function (e) {
          console.warn("[mod_pilono_colosos] Error cargando " + assetUrls.seatedLod0, e);
          return null;
        }),
        loadGLB(loader, assetUrls.seatedLod1).catch(function (e) {
          console.warn("[mod_pilono_colosos] Error cargando " + assetUrls.seatedLod1, e);
          return null;
        }),
      ]).then(function (pair) {
        var base0 = pair[0] ? configureLoadedScene(pair[0], meshOpts) : null;
        var base1 = pair[1] ? configureLoadedScene(pair[1], meshOpts) : null;
        if (!base0 && !base1) return;

        for (var i = 0; i < seatedPositions.length; i++) {
          var pos = seatedPositions[i];
          var c0 = base0 ? (i === 0 ? base0 : base0.clone(true)) : null;
          var c1 = base1 ? (i === 0 ? base1 : base1.clone(true)) : null;
          var lod = buildLODNode(THREE, c0 || c1, c1, colossusDist, pos.name);
          lod.position.set(pos.x, resolveGroundY(ctx, pos.x, pos.z), pos.z);
          lod.rotation.y = 0; // Mirando al Este (+X)
          group.add(lod);
        }
      });

      // 3. Cargar Coloso de Pie (LOD0 + LOD1) y repetir simetricamente en z = +-11.2
      var pStanding = Promise.all([
        loadGLB(loader, assetUrls.standingLod0).catch(function (e) {
          console.warn("[mod_pilono_colosos] Error cargando " + assetUrls.standingLod0, e);
          return null;
        }),
        loadGLB(loader, assetUrls.standingLod1).catch(function (e) {
          console.warn("[mod_pilono_colosos] Error cargando " + assetUrls.standingLod1, e);
          return null;
        }),
      ]).then(function (pair) {
        var base0 = pair[0] ? configureLoadedScene(pair[0], meshOpts) : null;
        var base1 = pair[1] ? configureLoadedScene(pair[1], meshOpts) : null;
        if (!base0 && !base1) return;

        for (var i = 0; i < standingPositions.length; i++) {
          var pos = standingPositions[i];
          var c0 = base0 ? (i === 0 ? base0 : base0.clone(true)) : null;
          var c1 = base1 ? (i === 0 ? base1 : base1.clone(true)) : null;
          var lod = buildLODNode(THREE, c0 || c1, c1, colossusDist, pos.name);
          lod.position.set(pos.x, resolveGroundY(ctx, pos.x, pos.z), pos.z);
          lod.rotation.y = 0; // Mirando al Este (+X)
          group.add(lod);
        }
      });

      readyPromise = Promise.all([pPylon, pSeated, pStanding]);
    }

    // Animacion sutil de los banderines al viento del desierto (opcional si el motor llama update)
    var updateFn = function (elapsed) {
      var pennants = group.userData._pennants;
      if (!pennants || !pennants.length) return;
      for (var i = 0; i < pennants.length; i++) {
        var p = pennants[i];
        p.mesh.rotation.y = p.baseRotY + Math.sin(elapsed * 2.1 + p.phase) * 0.055;
      }
    };
    group.userData.update = updateFn;
    if (ctx && Array.isArray(ctx.updaters)) {
      ctx.updaters.push(updateFn);
    } else if (ctx && typeof ctx.registerUpdater === "function") {
      ctx.registerUpdater(updateFn);
    }

    return {
      group: group,
      ready: readyPromise,
      assets: assetUrls,
      bounds: {
        minX: 46.8,
        maxX: 62.1,
        minY: 0.0,
        maxY: 29.7,
        minZ: -21.8,
        maxZ: 21.8,
      },
      clearPassage: {
        zMin: -4.95,
        zMax: 4.95,
        clearHeight: 11.4,
      },
    };
  };
})();

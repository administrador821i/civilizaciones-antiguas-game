/**
 * Módulo Civilización: Petra Real · Oasis de los Nabateos (petra)
 * Agente: agente-guardianes
 *
 * Elementos monumentales (GLB Blender 5.3 LOD0/LOD1 + entorno vivo Three.js):
 *   - Fachada monumental de Al-Khazneh / El Tesoro (0, 0, -34) esculpida en acantilado rosado
 *     con frontón partido, tholos central, urna real y columnas corintias
 *   - Desfiladero del Siq (0, 0, 56) con paso libre X ∈ [-6, 6]
 *   - Teatro Nabateo excavado en la roca (48, 0, 14) mirando a la plaza
 *   - Plaza ceremonial de arenisca rosada, oasis turquesa con palmeras arraigadas,
 *     altares de incienso nabateos y caravanas caminando
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  function getTHREE(helpers) {
    return (helpers && helpers.THREE) || window.THREE;
  }

  function getLoader(THREE, helpers) {
    if (helpers && helpers.gltfLoader) return helpers.gltfLoader;
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function prepGLBMesh(obj) {
    obj.traverse(function (c) {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        if (c.material) {
          var mats = Array.isArray(c.material) ? c.material : [c.material];
          for (var i = 0; i < mats.length; i++) {
            var m = mats[i];
            if (m && m.isMeshStandardMaterial) {
              var nm = ((m.name || "") + " " + (c.name || "")).toLowerCase();
              m.envMapIntensity = 0.85;
              m.map = null;
              m.metalnessMap = null;
              m.roughnessMap = null;
              if (/gold|oro|urn/.test(nm)) {
                m.color.setHex(0xf2c44e); m.metalness = 0.52; m.roughness = 0.28;
                if (m.emissive) { m.emissive.setHex(0x3d2800); m.emissiveIntensity = 0.28; }
              } else if (/cliff|canyon|siq|rock|roca/.test(nm)) {
                m.color.setHex(0xc47e65); m.metalness = 0.03; m.roughness = 0.84;
              } else {
                m.color.setHex(0xdf9e85); m.metalness = 0.03; m.roughness = 0.78;
              }
              m.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  function loadLODPair(THREE, loader, baseUrl, namePrefix, lodDist, fallbackFn) {
    var lod = new THREE.LOD();
    lod.name = "LOD_" + namePrefix;

    var loadOne = function (url) {
      return new Promise(function (resolve, reject) {
        if (!loader) return reject(new Error("No GLTFLoader"));
        loader.load(
          url,
          function (gltf) {
            var s = gltf.scene || (gltf.scenes && gltf.scenes[0]);
            if (!s) return reject(new Error("Empty GLB"));
            prepGLBMesh(s);
            resolve(s);
          },
          undefined,
          reject
        );
      });
    };

    var p = Promise.all([
      loadOne(baseUrl + namePrefix + "_lod0.glb"),
      loadOne(baseUrl + namePrefix + "_lod1.glb").catch(function () { return null; }),
    ])
      .then(function (res) {
        lod.addLevel(res[0], 0);
        if (res[1]) lod.addLevel(res[1], lodDist);
      })
      .catch(function () {
        if (typeof fallbackFn === "function") lod.addLevel(fallbackFn(), 0);
      });

    return { lod: lod, promise: p };
  }

  function addDesertPalm(THREE, parent, x, z, scale) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x8c6848, roughness: 0.86, metalness: 0.02 });
    var leafMat = new THREE.MeshStandardMaterial({ color: 0x43823d, roughness: 0.68, metalness: 0.0 });
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * scale, 0.34 * scale, 6.4 * scale, 8), trunkMat);
    trunk.position.y = 3.0 * scale; // rooted cleanly below y=0
    trunk.castShadow = true;
    g.add(trunk);
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      var frond = new THREE.Mesh(new THREE.BoxGeometry(2.4 * scale, 0.12 * scale, 0.60 * scale), leafMat);
      frond.position.set(Math.cos(a) * 1.1 * scale, 6.0 * scale, Math.sin(a) * 1.1 * scale);
      frond.rotation.set(0, -a, -0.34);
      frond.castShadow = true;
      g.add(frond);
    }
    parent.add(g);
  }

  window.CivModules["petra"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = getTHREE(helpers);
    if (!THREE) return null;

    var loader = getLoader(THREE, helpers);
    var baseUrl = (helpers.assetBase || "assets/blender/petra/");
    if (!baseUrl.endsWith("/")) baseUrl += "/";

    var group = new THREE.Group();
    group.name = "Civilizacion_Petra_Real";
    root.add(group);

    // 1. Rose-Sandstone Valley Floor & Ceremonial Plaza
    var valleyMat = new THREE.MeshStandardMaterial({ color: 0xd99e7c, roughness: 0.88, metalness: 0.02 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), valleyMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    var plazaMat = new THREE.MeshStandardMaterial({ color: 0xe3ac8c, roughness: 0.78, metalness: 0.04 });
    var plaza = new THREE.Mesh(new THREE.BoxGeometry(46, 0.08, 42), plazaMat);
    plaza.position.set(0, 0.04, 2);
    plaza.receiveShadow = true;
    group.add(plaza);

    // 2. Hero Blender GLBs (LOD0 + LOD1)
    // 2a. Al-Khazneh (El Tesoro) at (0, 0, -34) facing +Z
    var khazneh = loadLODPair(THREE, loader, baseUrl, "al_khazneh", 90, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(26, 38, 8), plazaMat);
      m.position.y = 19;
      return m;
    });
    khazneh.lod.position.set(0, 0, -34);
    group.add(khazneh.lod);

    // 2b. El Siq Canyon approach at (0, 0, 56) (clear corridor X in [-6, 6])
    var siq = loadLODPair(THREE, loader, baseUrl, "siq_canyon", 95, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(4, 22, 64), valleyMat);
      m.position.set(12, 11, 0);
      return m;
    });
    siq.lod.position.set(0, 0, 56);
    group.add(siq.lod);

    // 2c. Nabataean Rock-Cut Theater at (48, 0, 14) facing West toward plaza
    var theater = loadLODPair(THREE, loader, baseUrl, "teatro_petra", 90, function () {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 10, 16), plazaMat);
      m.position.y = 5;
      return m;
    });
    theater.lod.position.set(48, 0, 14);
    group.add(theater.lod);

    // 3. Nabataean Oasis Fluid Reflecting Pool on West side (-28, 0, 6) + Incense Altars
    var oasisOpts = { flowX: 0.12, flowZ: 0.30, flowSpeed: 0.50, waveAmp: 0.03, deepColor: 0x0d5c66, shallowColor: 0x30c2c9, opacity: 0.90 };
    var waterMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, oasisOpts)
      : new THREE.MeshStandardMaterial({
          color: 0x32b5bd,
          roughness: 0.14,
          metalness: 0.14,
          emissive: 0x0d3d45,
          emissiveIntensity: 0.24,
        });
    var rimMat = new THREE.MeshStandardMaterial({ color: 0xe0a484, roughness: 0.74, metalness: 0.04 });
    var oasisRim = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 22), rimMat);
    oasisRim.position.set(-30, 0.275, 4);
    oasisRim.receiveShadow = true;
    group.add(oasisRim);
    var oasisWater = new THREE.Mesh(new THREE.PlaneGeometry(14, 20, 12, 16), waterMat);
    oasisWater.rotation.x = -Math.PI / 2;
    oasisWater.position.set(-30, 0.58, 4);
    oasisWater.name = "Oasis_Agua_Petra";
    oasisWater.userData._gfxWaterKind = "turq";
    oasisWater.userData._gfxWaterOpts = oasisOpts;
    group.add(oasisWater);

    // Cascada sobre un labio de roca en la cabecera del estanque (cara en z = -5.5, borde de la piscina).
    // Lámina, gotas y bruma de efectos_agua.js; sus uniformes de tiempo y luz van con este módulo.
    var lip = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 4), new THREE.MeshStandardMaterial({ color: 0xc47e65, roughness: 0.84, metalness: 0.03 }));
    lip.position.set(-30, 5, -7.5);
    lip.castShadow = true; lip.receiveShadow = true;
    group.add(lip);
    var EA = window.EfectosAgua, tiempoAgua = { value: 0 };
    if (EA) {
      var caida = { x: -30, z: -5.5, nx: 0, nz: 1, ancho: 4, base: 0.62, alto: 9.38 };
      [EA.crearCascada(THREE, caida), EA.crearSalpicaduras(THREE, Object.assign({ semilla: 5 }, caida))].forEach(function (g) {
        group.add(g);
        g.traverse(function (c) {
          var u = c.material && c.material.uniforms;
          if (!u) return;
          if (u.uT) u.uT = tiempoAgua;
          if (u.uNie) u.uNie = { value: 0.0034 };
          if (u.uAlto) u.uAlto = { value: 700 };
          if (u.uAmb) u.uAmb = { value: new THREE.Color(0.9, 0.86, 0.82) };
          if (u.uNieC) u.uNieC = { value: new THREE.Color(0xd9b39a) };
        });
      });
    }

    // Nubes que cruzan el valle (billboards de efectos_cielo.js), con alcance fijo alrededor de la plaza
    var nubeMesh = null;
    if (window.EfectosCielo) {
      var texNubes = new THREE.TextureLoader().load("assets/blender/gliese_667/trozo/cumulos.webp");
      texNubes.colorSpace = THREE.SRGBColorSpace;
      nubeMesh = window.EfectosCielo.nubes(THREE, {
        textura: texNubes, n: 16, radio: 380, y0: 70, y1: 105, vel: 1,
        sol: new THREE.Vector3(0.5, 0.7, 0.35).normalize(),
      });
      group.add(nubeMesh);
      nubeMesh.userData.fijar({ opacidad: 0.26, n: 10 });
    }
    var centroFijo = { position: new THREE.Vector3(0, 0, 0) };

    // Cúpula de desierto: azul en el cénit, arena cálida en el horizonte y un halo junto al sol.
    // Colores aproximados en sRGB; el posprocesado del preset gráfico puede cambiar su tono. Radio dentro de la cámara (far 2200).
    var cupula = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
      uniforms: {
        cenit: { value: new THREE.Vector3(0.17, 0.42, 0.72) },
        horizonte: { value: new THREE.Vector3(0.94, 0.84, 0.69) },
        sol: { value: new THREE.Vector3(0.5, 0.7, 0.35).normalize() },
      },
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 cenit; uniform vec3 horizonte; uniform vec3 sol; varying vec3 vD;\n" +
        "void main(){ float h = clamp(vD.y, 0.0, 1.0); vec3 c = mix(horizonte, cenit, pow(h, 0.45));\n" +
        " float s = max(dot(normalize(vD), normalize(sol)), 0.0); c += vec3(1.0, 0.85, 0.55) * pow(s, 24.0) * 0.6;\n" +
        " gl_FragColor = vec4(c, 1.0); }",
      side: THREE.BackSide, depthWrite: false, fog: false,
    }));
    cupula.name = "petra_cupula_cielo"; cupula.renderOrder = -1; cupula.frustumCulled = false;
    group.add(cupula);

    // Ambiente de desierto (cielo de polvo, sol cálido, niebla arenosa). Se aplica una vez tras
    // applyCityTimeOfDay, para que el botón de hora de la ciudad siga funcionando después.
    var ambienteAplicado = false;
    function aplicarAmbiente() {
      var G = window.GameAPI;
      if (!G) return;
      var sol = G.getCitySunLight && G.getCitySunLight();
      var hemi = G.getCityHemiLight && G.getCityHemiLight();
      var sky = G.getCitySky && G.getCitySky();
      var escena = G.getCityScene && G.getCityScene();
      if (sol) { sol.color.setHex(0xffd9a0); sol.intensity = 2.8; }
      if (hemi) { hemi.color.setHex(0xd6e8f5); hemi.groundColor.setHex(0xb08258); hemi.intensity = 0.95; }
      if (escena && escena.fog) { escena.fog.color.setHex(0xe9c7a0); escena.fog.density = 0.0024; }
      // El cielo de la ciudad (THREE.Sky) sale gris-blanco aquí; Petra usa su propia cúpula de desierto
      if (sky) sky.visible = false;
      if (escena) escena.background = new THREE.Color(0xf0d6b0);
    }

    // 4 Nabataean incense braziers flanking the Treasury plaza
    var fireMat = new THREE.MeshStandardMaterial({ color: 0xff8b38, emissive: 0xff621a, emissiveIntensity: 1.8 });
    var embers = [];
    var altarCoords = [[-12, -14], [12, -14], [-12, 14], [12, 14]];
    for (var ai = 0; ai < altarCoords.length; ai++) {
      var ax = altarCoords[ai][0], az = altarCoords[ai][1];
      var ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.5, 8), rimMat);
      ped.position.set(ax, 0.75, az);
      ped.castShadow = true;
      group.add(ped);
      var flame = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), fireMat);
      flame.position.set(ax, 1.65, az);
      group.add(flame);
      embers.push(flame);
    }

    // 4. Grounded Oasis Palms exclusively around the Nabataean oasis basin (zero floating)
    var palmCoords = [
      [-39, -6], [-39, 4], [-39, 14],
      [-21, -7], [-21, 15], [-30, -15], [-30, 17],
    ];
    for (var pi = 0; pi < palmCoords.length; pi++) {
      addDesertPalm(THREE, group, palmCoords[pi][0], palmCoords[pi][1], 0.85 + (pi % 3) * 0.14);
    }

    // 5. Animated Nabataean Traders walking from the Siq into the Plaza
    var traders = [];
    var cloakColors = [0xc94a38, 0xe8b954, 0x3b6ea5, 0xf2e4ce];
    for (var ti = 0; ti < 10; ti++) {
      var tg = new THREE.Group();
      var body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.34, 1.45, 8),
        new THREE.MeshStandardMaterial({ color: cloakColors[ti % cloakColors.length], roughness: 0.76 })
      );
      body.position.y = 0.725;
      var head = new THREE.Mesh(
        new THREE.SphereGeometry(0.20, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xc9966b, roughness: 0.7 })
      );
      head.position.y = 1.62;
      tg.add(body);
      tg.add(head);
      var tx = (ti % 2 === 0 ? -2.0 : 2.0) + ((ti % 3) - 1) * 0.6;
      var tz = -12 + ti * 8.0;
      tg.position.set(tx, 0.08, tz);
      tg.userData = { speed: 0.65 + (ti % 3) * 0.2, dir: ti % 2 === 0 ? 1 : -1 };
      group.add(tg);
      traders.push(tg);
    }

    // 6. Walk Zones
    if (typeof helpers.addWalkZone === "function") {
      helpers.addWalkZone({ xMin: -85, xMax: 85, zMin: -65, zMax: 95, y: 0 });
    }

    // 7. Continuous Animation Updater
    root.userData = root.userData || {};
    root.userData.civUpdaters = root.userData.civUpdaters || [];
    // El bucle de la ciudad llama a cada updater como (dt, elapsed)
    root.userData.civUpdaters.push(function (dt, elapsed) {
      var step = Math.min(dt || 0.016, 0.05);
      // El botón de hora de la ciudad vuelve a mostrar THREE.Sky: de día lo oculto y uso la cúpula; de noche, lo que pone la ciudad
      var noche = window.GameAPI && window.GameAPI.getCityTimeMode && window.GameAPI.getCityTimeMode() === "night";
      cupula.visible = !noche;
      // el halo sigue al sol de la ciudad al cambiar la hora
      var solCiudad = window.GameAPI && window.GameAPI.getCitySunLight && window.GameAPI.getCitySunLight();
      if (solCiudad) cupula.material.uniforms.sol.value.copy(solCiudad.position).normalize();
      var cieloCiudad = window.GameAPI && window.GameAPI.getCitySky && window.GameAPI.getCitySky();
      if (!noche && cieloCiudad) cieloCiudad.visible = false;
      fireMat.emissiveIntensity = 1.6 + 0.45 * Math.sin(elapsed * 4.8);
      waterMat.emissiveIntensity = 0.20 + 0.07 * Math.sin(elapsed * 2.0);
      tiempoAgua.value = elapsed;
      if (!ambienteAplicado) { ambienteAplicado = true; aplicarAmbiente(); }
      if (nubeMesh) nubeMesh.userData.mover(step, centroFijo);
      for (var i = 0; i < traders.length; i++) {
        var u = traders[i].userData;
        traders[i].position.z += u.dir * u.speed * step;
        if (traders[i].position.z > 78) u.dir = -1;
        if (traders[i].position.z < -16) u.dir = 1;
        traders[i].position.y = 0.08 + Math.abs(Math.sin(elapsed * 5.2 + i)) * 0.06;
      }
    });

    return {
      group: group,
      ready: Promise.all([khazneh.promise, siq.promise, theater.promise]),
    };
  };
})();

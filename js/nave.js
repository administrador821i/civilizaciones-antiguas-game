/* ===== NAVE: Nave Espacial 3D «Horizonte-I» en la Tierra — Pilotaje Libre, Despegue y Salto al Espacio ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API || !API.THREE) {
    console.warn("[nave] window.GameAPI no disponible.");
    return;
  }

  var THREE = API.THREE;

  // Coordenadas seguras de la plataforma de aterrizaje en cada civilización (sin chocar con templos)
  var LANDING_PADS = {
    atlantis: { x: 12.0, z: 62.5, yaw: -0.45 },
    egypt:    { x: 16.0, z: -17.0, yaw: 0.65 },
    inca:     { x: -13.5, z: 27.5, yaw: 0.35 },
    babylon:  { x: 15.0, z: 54.0, yaw: -0.4 },
    rome:     { x: 18.0, z: 48.0, yaw: -0.5 },
    athens:       { x: 16.0, z: 40.0, yaw: -0.4 },
    tenochtitlan: { x: 16.0, z: 46.0, yaw: -0.35 },
    chichen:      { x: 16.0, z: 42.0, yaw: -0.35 },
    angkor:   { x: 15.0, z: 56.0, yaw: -0.4 },
    changan:  { x: 16.0, z: 46.0, yaw: -0.35 },
    petra:    { x: 15.5, z: 44.0, yaw: -0.35 }
  };

  /* ===== NAVEGACIÓN CONTINUA POR LA TIERRA (sin teletransporte) =====
     La nave recorre la superficie por círculo máximo: cada fotograma avanza
     unos grados según rumbo/velocidad, pasando por el camino entre
     civilizaciones. Funciones puras (probadas en pruebas/navegacion_tierra.test.mjs). */
  // NAV-TIERRA-INICIO
  var NavTierra = (function () {
    var D = Math.PI / 180;
    function normLon(lon) { return ((lon + 540) % 360) - 180; }
    // Avanza distGrados desde (lat,lon) con rumbo (0=N, 90=E). Devuelve {lat,lon}.
    function paso(lat, lon, rumboDeg, distGrados) {
      var f1 = lat * D, l1 = lon * D, th = rumboDeg * D, d = distGrados * D;
      var f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(th));
      var l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
      return { lat: f2 / D, lon: normLon(l2 / D) };
    }
    function distanciaGrados(aLat, aLon, bLat, bLon) {
      var f1 = aLat * D, f2 = bLat * D, df = (bLat - aLat) * D, dl = (bLon - aLon) * D;
      var h = Math.sin(df / 2) * Math.sin(df / 2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
      return 2 * Math.asin(Math.min(1, Math.sqrt(h))) / D;
    }
    // Velocidad angular (grados/s): crucero, turbo (Shift) y súper velocidad
    // (Shift sostenido con W y altura de crucero: se cruza un océano en segundos,
    // pero se sigue pasando por la superficie, sin salto de golpe).
    function velocidadGrados(boost, gas, alt) {
      if (gas <= 0) return gas < 0 ? -1.2 : 0;
      if (boost && alt >= 13) return 24;
      if (boost) return 9;
      return 3;
    }
    // Civilización más cercana si está a alcance de aterrizaje (grados) y bajo.
    function civAterrizable(lat, lon, alt, civs) {
      var mejor = null, mejorD = 3.2;
      (civs || []).forEach(function (c) {
        var d = distanciaGrados(lat, lon, c.lat, c.lon);
        if (d < mejorD) { mejorD = d; mejor = c; }
      });
      return (mejor && alt <= 13.5) ? { civ: mejor, grados: mejorD } : null;
    }
    return { paso: paso, distanciaGrados: distanciaGrados, velocidadGrados: velocidadGrados, civAterrizable: civAterrizable, normLon: normLon };
  })();
  // NAV-TIERRA-FIN

  var state = {
    shipGroup: null,
    padGroup: null,
    thrusters: [],
    strobes: [],
    exhaustPts: null,
    exhaustPos: null,
    exhaustVel: null,
    globeShip: null,
    padPos: new THREE.Vector3(12, 0, 62),
    padYaw: 0,
    nearShip: false,
    modalOpen: false,
    // Modos de la nave: "parked" | "launching" | "flying"
    flightMode: "parked",
    launchTime: 0,
    launchTarget: "mundos", // "mundos" | "localgroup"
    shipPos: new THREE.Vector3(),
    shipYaw: 0,
    shipPitch: 0,
    shipRoll: 0,
    shipSpeed: 0,
    warpActive: false,
    tierra: { activa: false, rumbo: 90, vel: 0 }, // navegación continua por el globo
    warpRaf: 0
  };

  /* ==================== AUDIO PROCEDURAL DE TURBINA / COHETE (WEB AUDIO API) ==================== */
  function playRocketAudio(kind) {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var now = ctx.currentTime;
      var dur = kind === "warp" ? 2.6 : 3.4;

      // Ruido grave de motor cohete
      var sr = ctx.sampleRate;
      var buf = ctx.createBuffer(1, Math.floor(sr * dur), sr);
      var data = buf.getChannelData(0);
      var last = 0;
      for (var i = 0; i < data.length; i++) {
        var w = Math.random() * 2 - 1;
        last = (last + 0.06 * w) / 1.06;
        data[i] = last * 3.2;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;

      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(140, now);
      lp.frequency.exponentialRampToValueAtTime(kind === "warp" ? 1800 : 950, now + dur * 0.75);

      var gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);

      // Turbina iónica ascendente
      var osc = ctx.createOscillator();
      var og = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(75, now);
      osc.frequency.exponentialRampToValueAtTime(kind === "warp" ? 680 : 360, now + dur * 0.85);
      og.gain.setValueAtTime(0.005, now);
      og.gain.linearRampToValueAtTime(0.08, now + 0.6);
      og.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);

      setTimeout(function () { try { ctx.close(); } catch (_) {} }, (dur + 0.3) * 1000);
    } catch (_) {}
  }

  /* ==================== MODELO 3D DE ALTA NITIDEZ DE LA NAVE «HORIZONTE-I» ==================== */
  function buildHullTextures() {
    var S = 512;
    var cMap = document.createElement("canvas"); cMap.width = cMap.height = S;
    var cBmp = document.createElement("canvas"); cBmp.width = cBmp.height = S;
    var g = cMap.getContext("2d"), gb = cBmp.getContext("2d");
    var grad = g.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, "#f5f9fd"); grad.addColorStop(0.5, "#e2ecf6"); grad.addColorStop(1, "#cbd8e6");
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    gb.fillStyle = "#888888"; gb.fillRect(0, 0, S, S);
    g.strokeStyle = "#475569"; g.lineWidth = 2;
    gb.strokeStyle = "#222222"; gb.lineWidth = 3;
    for (var y = 0; y < S; y += 64) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke();
      gb.beginPath(); gb.moveTo(0, y); gb.lineTo(S, y); gb.stroke();
      for (var x = (y % 128 === 0 ? 0 : 48); x < S; x += 96) {
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke();
        gb.beginPath(); gb.moveTo(x, y); gb.lineTo(x, y + 64); gb.stroke();
        g.fillStyle = "#64748b";
        g.fillRect(x + 5, y + 5, 3, 3); g.fillRect(x + 86, y + 5, 3, 3);
      }
    }
    g.fillStyle = "#1e293b"; g.fillRect(0, 200, S, 32);
    g.fillStyle = "#f4c44e"; g.fillRect(0, 232, S, 14);
    g.fillStyle = "#38bdf8"; g.fillRect(0, 248, S, 6);
    var tMap = new THREE.CanvasTexture(cMap);
    tMap.colorSpace = THREE.SRGBColorSpace;
    tMap.wrapS = tMap.wrapT = THREE.RepeatWrapping; tMap.repeat.set(2, 2); tMap.anisotropy = 8;
    var tBmp = new THREE.CanvasTexture(cBmp);
    tBmp.wrapS = tBmp.wrapT = THREE.RepeatWrapping; tBmp.repeat.set(2, 2); tBmp.anisotropy = 8;
    return { map: tMap, bump: tBmp };
  }

  function buildSpaceshipMesh() {
    var g = new THREE.Group();
    var hTex = buildHullTextures();

    var hullMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: hTex.map, bumpMap: hTex.bump, bumpScale: 0.04, roughness: 0.20, metalness: 0.72 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x162032, roughness: 0.34, metalness: 0.80 });
    var titanMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.24, metalness: 0.88 });
    var goldMat = new THREE.MeshStandardMaterial({ color: 0xf7ca52, roughness: 0.14, metalness: 0.96, emissive: 0x3a1d00, emissiveIntensity: 0.24 });
    var glassMat = new THREE.MeshStandardMaterial({
      color: 0x061b33, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.05, metalness: 0.92, transparent: true, opacity: 0.82
    });
    var hudMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x7ef9ff });
    var plasmaMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });

    // Fuselaje aerodinámico continuo esculpido con LatheGeometry (eje -Z = proa / frente)
    var prof = [
      new THREE.Vector2(0.02, -6.2),
      new THREE.Vector2(0.42, -5.2),
      new THREE.Vector2(0.95, -3.5),
      new THREE.Vector2(1.38, -1.2),
      new THREE.Vector2(1.54,  1.1),
      new THREE.Vector2(1.42,  3.3),
      new THREE.Vector2(0.98,  3.9),
      new THREE.Vector2(0.02,  4.05)
    ];
    var fuseGeo = new THREE.LatheGeometry(prof, 30);
    fuseGeo.rotateX(Math.PI / 2);
    var fuselage = new THREE.Mesh(fuseGeo, hullMat);
    fuselage.scale.set(1.18, 0.68, 1.0);
    fuselage.position.set(0, 1.88, 0);
    fuselage.castShadow = true;
    g.add(fuselage);

    // Punta sensora de proa + quilla ventral de carbono
    var noseProbe = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.05, 10), goldMat);
    noseProbe.rotation.x = -Math.PI / 2; noseProbe.position.set(0, 1.88, -6.65); g.add(noseProbe);
    var belly = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.15, 6.2, 16), darkMat);
    belly.rotation.x = Math.PI / 2; belly.scale.set(1.08, 1.0, 0.42); belly.position.set(0, 1.32, 0.4); g.add(belly);

    // Franja dorsal de titanio y oricalco con rejillas luminosas cian
    var spine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 6.0), darkMat);
    spine.position.set(0, 2.78, 0.85);
    g.add(spine);
    var spineGold = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 5.8), goldMat);
    spineGold.position.set(0, 2.82, 0.85);
    g.add(spineGold);
    for (var sv = 0; sv < 4; sv++) {
      var vent = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.36), hudMat);
      vent.position.set(0, 2.8, 0.6 + sv * 0.78); g.add(vent);
    }

    // Cabina panorámica cristalina con consola holográfica y marco estructural
    var dash = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.4), hudMat);
    dash.position.set(0, 2.48, -2.45); dash.rotation.x = 0.4; g.add(dash);
    var canopy = new THREE.Mesh(new THREE.SphereGeometry(1.06, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), glassMat);
    canopy.scale.set(0.94, 0.68, 2.02);
    canopy.position.set(0, 2.38, -1.75);
    g.add(canopy);
    var cFrame = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.055, 8, 26, Math.PI), darkMat);
    cFrame.scale.set(0.95, 0.7, 1.0); cFrame.position.set(0, 2.4, -1.85); g.add(cFrame);

    // Alas delta biseladas + canards frontales + borde de ataque en grafito
    var wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(5.1, 2.35);
    wingShape.lineTo(4.75, 3.65);
    wingShape.lineTo(0.4, 2.9);
    wingShape.lineTo(0, 2.65);
    wingShape.closePath();
    var wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
    wingGeo.rotateX(Math.PI / 2);

    var canardShape = new THREE.Shape();
    canardShape.moveTo(0, 0); canardShape.lineTo(1.75, 0.85); canardShape.lineTo(1.55, 1.3); canardShape.lineTo(0, 1.05); canardShape.closePath();
    var canardGeo = new THREE.ExtrudeGeometry(canardShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 1 });
    canardGeo.rotateX(Math.PI / 2);

    var rWing = new THREE.Mesh(wingGeo, hullMat);
    rWing.position.set(0.88, 1.78, -0.45);
    rWing.castShadow = true;
    g.add(rWing);

    var lWing = new THREE.Mesh(wingGeo, hullMat);
    lWing.scale.x = -1;
    lWing.position.set(-0.88, 1.78, -0.45);
    lWing.castShadow = true;
    g.add(lWing);

    [-1, 1].forEach(function (side) {
      var canard = new THREE.Mesh(canardGeo, darkMat);
      canard.scale.x = side; canard.position.set(side * 0.78, 1.72, -4.05); g.add(canard);
      var wEdge = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.14, 0.34), darkMat);
      wEdge.position.set(side * 3.35, 1.82, 0.7); wEdge.rotation.y = side * -0.42; g.add(wEdge);
      var wGold = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 0.22), goldMat);
      wGold.position.set(side * 3.1, 1.84, 1.48); wGold.rotation.y = side * -0.24; g.add(wGold);
    });

    // Aletas estabilizadoras verticales + estroboscopios de navegación
    var strobes = [];
    [-5.45, 5.45].forEach(function (wx, idx) {
      var fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.72, 1.85), darkMat);
      fin.position.set(wx, 2.48, 2.55);
      fin.rotation.z = idx === 0 ? 0.26 : -0.26;
      fin.castShadow = true;
      g.add(fin);

      var trim = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 1.88), goldMat);
      trim.position.set(wx + (idx === 0 ? -0.18 : 0.18), 3.28, 2.55);
      g.add(trim);

      var strobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 10, 10),
        new THREE.MeshBasicMaterial({ color: idx === 0 ? 0xff3b3b : 0x4ade80 })
      );
      strobe.position.set(wx + (idx === 0 ? -0.2 : 0.2), 3.46, 2.55);
      g.add(strobe);
      strobes.push(strobe);
    });

    // Góndolas de propulsión iónica gemelas + boquillas de titanio + conos de plasma
    var thrusters = [];
    [-1.82, 1.82].forEach(function (tx) {
      var pod = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 3.65, 18), darkMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(tx, 1.66, 2.25);
      pod.castShadow = true;
      g.add(pod);

      var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.62, 0.85, 18), titanMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(tx, 1.66, 3.95);
      g.add(nozzle);

      var intake = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.06, 8, 20), goldMat);
      intake.position.set(tx, 1.66, 0.42);
      g.add(intake);

      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.085, 10, 22), glowMat);
      ring.position.set(tx, 1.66, 4.38);
      g.add(ring);

      var plume = new THREE.Mesh(new THREE.ConeGeometry(0.54, 3.4, 14, 1, true), plasmaMat.clone());
      plume.rotation.x = Math.PI / 2;
      plume.position.set(tx, 1.66, 6.0);
      plume.scale.set(0.65, 0.35, 0.65);
      g.add(plume);
      thrusters.push(plume);
    });

    // Propulsor ventral VTOL para despegue vertical
    var vtolRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 10, 24), glowMat);
    vtolRing.rotation.x = Math.PI / 2;
    vtolRing.position.set(0, 0.85, 0.6);
    g.add(vtolRing);

    var vtolPlume = new THREE.Mesh(new THREE.ConeGeometry(0.72, 3.8, 14, 1, true), plasmaMat.clone());
    vtolPlume.rotation.x = Math.PI;
    vtolPlume.position.set(0, -1.1, 0.6);
    vtolPlume.scale.set(0.5, 0.25, 0.5);
    g.add(vtolPlume);
    thrusters.push(vtolPlume);

    // 3 Patas de aterrizaje hidráulicas + rampa de embarque
    [[0, -2.5], [-1.9, 1.9], [1.9, 1.9]].forEach(function (lp) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.25, 8), darkMat);
      leg.position.set(lp[0], 0.62, lp[1]);
      g.add(leg);
      var foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.16, 10), goldMat);
      foot.position.set(lp[0], 0.08, lp[1]);
      g.add(foot);
    });

    var ramp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 2.4), darkMat);
    ramp.position.set(0, 0.48, -4.4);
    ramp.rotation.x = 0.34;
    g.add(ramp);

    var shipLight = new THREE.PointLight(0x38bdf8, 4.5, 22, 1.6);
    shipLight.position.set(0, 2.8, 0.8);
    g.add(shipLight);

    // Partículas de ignición / escape de plasma
    var pCount = 90;
    var pPos = new Float32Array(pCount * 3);
    var pVel = new Float32Array(pCount * 3);
    for (var i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 1.4;
      pPos[i * 3 + 1] = -Math.random() * 4;
      pPos[i * 3 + 2] = 0.6 + (Math.random() - 0.5) * 1.4;
      pVel[i * 3] = (Math.random() - 0.5) * 2.2;
      pVel[i * 3 + 1] = -8 - Math.random() * 12;
      pVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
    }
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    var pMat = new THREE.PointsMaterial({
      color: 0x7dd3fc, size: 0.55, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var pts = new THREE.Points(pGeo, pMat);
    g.add(pts);

    return { group: g, thrusters: thrusters, strobes: strobes, exhaustPts: pts, exhaustPos: pPos, exhaustVel: pVel };
  }

  function spawnShipInCity(civ) {
    cleanupCityShip();
    var world = API.getCityWorldGroup();
    if (!world || !civ) return;

    var cfg = LANDING_PADS[civ.id] || { x: (civ.spawn ? civ.spawn.x : 0) + 11, z: (civ.spawn ? civ.spawn.z : 40) - 4, yaw: -0.4 };
    var y = API.getCityGroundHeight(cfg.x, cfg.z);
    state.padPos.set(cfg.x, y, cfg.z);
    state.padYaw = cfg.yaw || 0;

    // Plataforma holográfica de lanzamiento en la Tierra
    var pad = new THREE.Group();
    pad.position.set(cfg.x, y + 0.04, cfg.z);

    var base = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.2, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 })
    );
    base.position.y = 0.08;
    base.receiveShadow = true;
    pad.add(base);

    var outerRing = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 5.35, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.21;
    pad.add(outerRing);

    var innerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.85, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4c44e, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.22;
    pad.add(innerRing);

    // Faro de luz sutil para ubicar tu nave desde lejos
    var beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.45, 22, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
    );
    beacon.position.y = 11.2;
    pad.add(beacon);

    world.add(pad);
    state.padGroup = pad;

    // Construir nave física sobre la plataforma
    var built = buildSpaceshipMesh();
    built.group.position.copy(state.padPos).add(new THREE.Vector3(0, 0.2, 0));
    built.group.rotation.y = state.padYaw;
    world.add(built.group);

    state.shipGroup = built.group;
    state.thrusters = built.thrusters;
    state.strobes = built.strobes;
    state.exhaustPts = built.exhaustPts;
    state.exhaustPos = built.exhaustPos;
    state.exhaustVel = built.exhaustVel;
    state.flightMode = "parked";
    state.shipPos.copy(built.group.position);
    state.shipYaw = state.padYaw;
    state.shipPitch = 0;
    state.shipRoll = 0;
    state.shipSpeed = 0;
  }

  function cleanupCityShip() {
    var world = API.getCityWorldGroup();
    if (state.shipGroup && world) world.remove(state.shipGroup);
    if (state.padGroup && world) world.remove(state.padGroup);
    state.shipGroup = null;
    state.padGroup = null;
    state.thrusters = [];
    state.strobes = [];
    state.exhaustPts = null;
    state.flightMode = "parked";
    state.nearShip = false;
    if (dom.prompt) dom.prompt.classList.remove("show");
    if (dom.cockpitHud) dom.cockpitHud.classList.remove("show");
  }

  // Nave orbital miniatura girando alrededor de la Tierra en el modo Globo
  function buildGlobeOrbitShip() {
    if (!API.globeScene || state.globeShip) return;
    var g = new THREE.Group();
    var body = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.36, 8),
      new THREE.MeshStandardMaterial({ color: 0xeaf4ff, emissive: 0x0ea5e9, emissiveIntensity: 0.65, metalness: 0.8, roughness: 0.2 })
    );
    body.rotation.x = Math.PI / 2;
    g.add(body);
    var wings = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.03, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xf4c44e, metalness: 0.9, roughness: 0.2 })
    );
    g.add(wings);
    var glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x5eead4 })
    );
    glow.position.z = 0.22;
    g.add(glow);
    API.globeScene.add(g);
    state.globeShip = g;
  }

  /* ==================== ESTILOS Y UI DE CABINA / COMPUTADORA DE VUELO ==================== */
  function injectStyles() {
    if (document.getElementById("nave-styles")) return;
    var st = document.createElement("style");
    st.id = "nave-styles";
    st.textContent = [
      "#nave-prompt{position:fixed;bottom:98px;left:50%;transform:translateX(-50%);z-index:820;display:none;align-items:center;gap:10px;padding:9px 15px;border-radius:14px;background:rgba(8,16,32,0.94);border:1.5px solid #38bdf8;box-shadow:0 8px 30px rgba(14,165,233,0.42);color:#f0f9ff;font-size:13px;font-weight:700;backdrop-filter:blur(10px);}",
      "#nave-prompt.show{display:flex;}",
      "#nave-prompt kbd{background:#38bdf8;color:#041220;padding:2px 8px;border-radius:6px;font-weight:900;}",
      "#nave-prompt button{border:none;border-radius:9px;padding:6px 12px;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;font-weight:800;cursor:pointer;font-size:12px;}",

      /* Modal Computadora de Vuelo */
      "#nave-modal-bg{position:fixed;inset:0;z-index:9200;display:none;align-items:center;justify-content:center;background:rgba(3,8,18,0.82);backdrop-filter:blur(10px);padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}",
      "#nave-modal-bg.show{display:flex;}",
      ".nave-modal{width:min(620px,96vw);background:linear-gradient(180deg,#0c162b,#070d1a);border:1.5px solid rgba(56,189,248,0.48);border-radius:20px;padding:22px 24px;color:#eef6ff;box-shadow:0 24px 70px rgba(0,0,0,0.75);}",
      ".nave-kicker{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#38bdf8;margin-bottom:4px;}",
      ".nave-modal h2{margin:0 0 8px;font-size:21px;color:#fff;}",
      ".nave-modal p{margin:0 0 14px;font-size:13px;line-height:1.55;color:#b8c9e0;}",
      ".nave-dest-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;}",
      ".nave-dest{text-align:left;padding:13px 14px;border-radius:14px;border:1px solid rgba(138,180,248,0.28);background:rgba(255,255,255,0.04);color:#eef6ff;cursor:pointer;transition:all .16s;}",
      ".nave-dest:hover{border-color:#38bdf8;background:rgba(56,189,248,0.14);transform:translateY(-2px);}",
      ".nave-dest.primary{border-color:rgba(244,196,84,0.55);background:rgba(244,196,84,0.09);}",
      ".nave-dest b{display:block;font-size:14px;color:#fff;margin-bottom:4px;}",
      ".nave-dest span{display:block;font-size:12px;color:#a9bdd8;line-height:1.4;}",
      ".nave-foot{display:flex;justify-content:flex-end;gap:8px;}",
      ".nave-close-btn{border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06);color:#dbeafe;padding:8px 16px;border-radius:10px;font-weight:700;cursor:pointer;}",

      /* HUD Visor de Cabina (Vuelo Libre + Despegue) */
      "#nave-cockpit-hud{position:fixed;inset:0;z-index:860;display:none;pointer-events:none;font-family:ui-monospace,Consolas,monospace;}",
      "#nave-cockpit-hud.show{display:block;}",
      ".nave-visor-frame{position:absolute;inset:0;border:2px solid rgba(56,189,248,0.22);box-shadow:inset 0 0 90px rgba(6,18,38,0.65);pointer-events:none;}",
      ".nave-reticle{position:absolute;left:50%;top:50%;width:54px;height:54px;transform:translate(-50%,-50%);border:1.5px solid rgba(94,234,212,0.75);border-radius:50%;box-shadow:0 0 18px rgba(56,189,248,0.35);}",
      ".nave-reticle::before,.nave-reticle::after{content:'';position:absolute;background:#5eead4;}",
      ".nave-reticle::before{left:50%;top:-10px;width:2px;height:14px;transform:translateX(-50%);}",
      ".nave-reticle::after{top:50%;left:-10px;height:2px;width:14px;transform:translateY(-50%);}",
      ".nave-telemetry{position:absolute;top:16px;left:50%;transform:translateX(-50%);display:flex;gap:14px;align-items:center;padding:9px 18px;border-radius:14px;background:rgba(6,14,28,0.88);border:1px solid rgba(56,189,248,0.45);color:#e0f2fe;font-size:12.5px;pointer-events:auto;backdrop-filter:blur(10px);}",
      ".nave-telemetry b{color:#5eead4;font-size:14px;}",
      ".nave-flight-bar{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:10px 14px;border-radius:16px;background:rgba(6,14,28,0.90);border:1px solid rgba(56,189,248,0.45);pointer-events:auto;font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:95vw;}",
      ".nave-flight-hint{font-size:11.5px;color:#bae6fd;margin-right:6px;}",
      ".nave-fbtn{border:1px solid rgba(56,189,248,0.45);background:rgba(14,165,233,0.22);color:#e0f2fe;padding:7px 13px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;}",
      ".nave-fbtn:hover{background:rgba(14,165,233,0.45);}",
      ".nave-fbtn.gold{border:none;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;}",
      ".nave-launch-banner{position:absolute;top:24%;left:50%;transform:translateX(-50%);text-align:center;color:#fff;text-shadow:0 4px 24px rgba(14,165,233,0.9);display:none;}",
      ".nave-launch-banner.show{display:block;}",
      ".nave-launch-banner h2{margin:0;font-size:34px;letter-spacing:.12em;color:#f4c454;}",
      ".nave-launch-banner p{margin:6px 0 0;font-size:14px;color:#bae6fd;}",

      /* Túnel hiperespacial de velocidad luz */
      "#nave-warp-canvas{position:fixed;inset:0;z-index:9350;display:none;pointer-events:none;background:#020612;}",
      "#nave-warp-canvas.show{display:block;}",
      "@media (max-width:680px){.nave-dest-grid{grid-template-columns:1fr;}}"
    ].join("\n");
    document.head.appendChild(st);
  }

  var dom = {};

  function buildUI() {
    // Prompt [E] al acercarse a la nave
    var pr = document.createElement("div");
    pr.id = "nave-prompt";
    pr.innerHTML = '<kbd>E</kbd><span>Nave Espacial «Horizonte-I» lista para despegar</span><button type="button" id="nave-prompt-btn">🚀 Abordar</button>';
    document.body.appendChild(pr);
    dom.prompt = pr;

    // Modal Computadora de Vuelo
    var mbg = document.createElement("div");
    mbg.id = "nave-modal-bg";
    mbg.innerHTML = [
      '<div class="nave-modal" role="dialog" aria-label="Computadora de Vuelo Horizonte-I">',
      '  <div class="nave-kicker">Nave Exploradora «Horizonte-I» · Motores de Plasma 100%</div>',
      '  <h2>🚀 Selecciona tu Plan de Vuelo desde la Tierra</h2>',
      '  <p>Puedes pilotar tu nave manualmente sobre las civilizaciones antiguas y romper la atmósfera al subir, o iniciar el despegue directo al espacio profundo.</p>',
      '  <div class="nave-dest-grid">',
      '    <button type="button" class="nave-dest primary" id="nave-go-fly">',
      '      <b>🕹️ Pilotar Nave en Vuelo Libre</b>',
      '      <span>Despega sobre la ciudad con WASD + Shift (turbo) y súper velocidad en altura. Ya no te expulsa al espacio: el salto es solo con H o el botón.</span>',
      '    </button>',
      '    <button type="button" class="nave-dest primary" id="nave-go-tierra">',
      '      <b>🌍 Navegar la Tierra entre civilizaciones</b>',
      '      <span>Pilota sobre la superficie completa sin teletransporte: WASD rumbo, Shift turbo y súper velocidad en altura, Espacio/Q subir y bajar. Baja cerca de una civilización y pulsa F para estacionarte en ella.</span>',
      '    </button>',
      '    <button type="button" class="nave-dest primary" id="nave-go-mundos">',
      '      <b>🪐 Despegar a Mundos Habitables (45)</b>',
      '      <span>Despegue cinematográfico + salto hiperespacial al Acto IV (Próxima Centauri b, TRAPPIST-1 e, K2-18 b, Kepler-442 b).</span>',
      '    </button>',
      '    <button type="button" class="nave-dest" id="nave-go-galaxies">',
      '      <b>🌀 Pilotar entre Galaxias (Grupo Local)</b>',
      '      <span>Salto intergaláctico directo para pilotar «Horizonte-I» entre las 6 galaxias y 51 sistemas solares del Universo 3D.</span>',
      '    </button>',
      '    <button type="button" class="nave-dest" id="nave-go-orbit">',
      '      <b>🌍 Subir a Órbita de la Tierra</b>',
      '      <span>Regresa al globo terráqueo / Satélite 3D para volar hacia otra de las 11 civilizaciones antiguas.</span>',
      '    </button>',
      '  </div>',
      '  <div class="nave-foot">',
      '    <button type="button" class="nave-close-btn" id="nave-close-modal">Bajar de la nave</button>',
      '  </div>',
      '</div>'
    ].join("");
    document.body.appendChild(mbg);
    dom.modalBg = mbg;

    // HUD de Cabina durante vuelo o despegue
    var chud = document.createElement("div");
    chud.id = "nave-cockpit-hud";
    chud.innerHTML = [
      '<div class="nave-visor-frame"></div>',
      '<div class="nave-reticle"></div>',
      '<div class="nave-telemetry">',
      '  <span>NAVE <b>HORIZONTE-I</b></span>',
      '  <span>ALT <b id="nave-tel-alt">0 m</b></span>',
      '  <span>VEL <b id="nave-tel-spd">0 km/h</b></span>',
      '  <span id="nave-tel-zone">ATMÓSFERA</span>',
      '</div>',
      '<div class="nave-launch-banner" id="nave-launch-banner">',
      '  <h2 id="nave-launch-title">IGNICIÓN</h2>',
      '  <p id="nave-launch-sub">Abandonando la atmósfera terrestre…</p>',
      '</div>',
      '<div class="nave-flight-bar" id="nave-flight-bar">',
      '  <span class="nave-flight-hint"><b>WASD</b> volar · <b>Espacio/Q</b> subir/bajar · <b>Shift</b> Turbo · <b>Shift+W en altura</b> Súper velocidad · <b>H</b> salto al espacio</span>',
      '  <button type="button" class="nave-fbtn gold" id="nave-hud-mundos">🪐 Salto a Mundos Habitables</button>',
      '  <button type="button" class="nave-fbtn" id="nave-hud-land">🛬 Aterrizar y Bajar [F]</button>',
      '</div>'
    ].join("");
    document.body.appendChild(chud);
    dom.cockpitHud = chud;
    dom.telAlt = document.getElementById("nave-tel-alt");
    dom.telSpd = document.getElementById("nave-tel-spd");
    dom.telZone = document.getElementById("nave-tel-zone");
    dom.launchBanner = document.getElementById("nave-launch-banner");
    dom.launchTitle = document.getElementById("nave-launch-title");
    dom.launchSub = document.getElementById("nave-launch-sub");
    dom.flightBar = document.getElementById("nave-flight-bar");

    // Canvas túnel velocidad luz
    var wCan = document.createElement("canvas");
    wCan.id = "nave-warp-canvas";
    document.body.appendChild(wCan);
    dom.warpCanvas = wCan;

    // Botón rápido "🚀 Mi Nave" dentro del HUD de ciudad
    var cityBar = document.querySelector(".game-toolbar");
    if (cityBar && !document.getElementById("nave-toolbar-btn")) {
      var tb = document.createElement("button");
      tb.id = "nave-toolbar-btn";
      tb.type = "button";
      tb.className = "g-btn gold";
      tb.textContent = "🚀 Mi Nave";
      tb.title = "Abordar tu nave espacial «Horizonte-I» para volar y salir al espacio";
      tb.addEventListener("click", openFlightComputer);
      cityBar.appendChild(tb);
    }

    // Botón rápido "🚀 Nave Horizonte-I" también en el modo Globo
    var switcher = document.querySelector(".gm3d-switcher");
    if (switcher && !document.getElementById("nave-globe-btn")) {
      var gb = document.createElement("button");
      gb.id = "nave-globe-btn";
      gb.type = "button";
      gb.className = "gm3d-pill";
      gb.style.cssText = "border-color:rgba(244,196,84,0.65);color:#fde68a;";
      gb.textContent = "🚀 Nave Horizonte-I";
      gb.title = "Abrir la computadora de vuelo de tu nave espacial «Horizonte-I»";
      gb.addEventListener("click", openFlightComputer);
      var keyBtn = document.getElementById("gm3d-key-btn");
      if (keyBtn) switcher.insertBefore(gb, keyBtn);
      else switcher.appendChild(gb);
    }

    // Eventos UI
    document.getElementById("nave-prompt-btn").addEventListener("click", openFlightComputer);
    document.getElementById("nave-close-modal").addEventListener("click", closeFlightComputer);
    mbg.addEventListener("click", function (e) { if (e.target === mbg) closeFlightComputer(); });

    document.getElementById("nave-go-tierra").addEventListener("click", function () {
      closeFlightComputer();
      startEarthNavigation();
    });
    document.getElementById("nave-go-fly").addEventListener("click", function () {
      closeFlightComputer();
      startManualFlight();
    });
    document.getElementById("nave-go-mundos").addEventListener("click", function () {
      closeFlightComputer();
      startCinematicLaunch("mundos");
    });
    document.getElementById("nave-go-galaxies").addEventListener("click", function () {
      closeFlightComputer();
      startCinematicLaunch("localgroup");
    });
    document.getElementById("nave-go-orbit").addEventListener("click", function () {
      closeFlightComputer();
      if (API.getActiveMode() === "city") API.exitCityToEarth();
    });

    document.getElementById("nave-hud-mundos").addEventListener("click", function () { triggerWarpToSpace("mundos"); });
    document.getElementById("nave-hud-land").addEventListener("click", landShipAndExit);

    // Atajos en vuelo: F / Esc para aterrizar, H para salto hiperespacial, Esc cierra modal
    document.addEventListener("keydown", function (e) {
      var k = e.key.toLowerCase();
      if (k === "escape" && state.modalOpen) {
        e.stopImmediatePropagation();
        closeFlightComputer();
        return;
      }
      if (state.tierra.activa) {
        if (k === "f") { landOnNearestCiv(); return; }
        if (k === "escape") { stopEarthNavigation(); return; }
      }
      if (state.flightMode === "flying") {
        if (k === " " || k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright") {
          e.preventDefault();
        }
        if (k === "escape") {
          e.stopImmediatePropagation();
          landShipAndExit();
          return;
        }
        if (k === "f") landShipAndExit();
        else if (k === "h") triggerWarpToSpace("mundos");
      }
    }, true);
  }

  /* ==================== LÓGICA DE ABORDAJE, VUELO MANUAL Y DESPEGUE ==================== */
  function openFlightComputer() {
    if (document.pointerLockElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    state.modalOpen = true;
    API.paused = true;
    dom.modalBg.classList.add("show");
  }

  function closeFlightComputer() {
    state.modalOpen = false;
    dom.modalBg.classList.remove("show");
    if (state.flightMode === "parked") API.paused = false;
  }

  /* Navegación continua por la superficie de la Tierra: mueve el punto
     lat/lon del globo fotograma a fotograma (círculo máximo), así se pasa
     por océanos y continentes entre civilizaciones, sin pausa ni salto. */
  function startEarthNavigation() {
    if (API.getActiveMode() === "city") API.exitCityToEarth();
    state.tierra.activa = true;
    state.tierra.rumbo = 90; // rumbo este inicial
    state.tierra.vel = 0;
    if (API.geState) { API.geState.flight = null; API.geState.tAlt = Math.max(API.geState.tAlt || 14.5, 13); }
    dom.cockpitHud.classList.add("show");
    dom.flightBar.style.display = "flex";
    mejorarSuperficieTierra();
    playRocketAudio("launch");
  }
  function stopEarthNavigation() {
    state.tierra.activa = false;
    dom.cockpitHud.classList.remove("show");
  }
  function landOnNearestCiv() {
    var g = API.geState; if (!g) return false;
    var hit = NavTierra.civAterrizable(g.lat, g.lon, g.alt, API.CIVILIZATIONS);
    if (!hit) return false;
    stopEarthNavigation();
    // Descenso continuo existente hacia la ciudad (no teletransporte seco).
    if (typeof API.startDiveToCity === "function") API.startDiveToCity(hit.civ, null);
    else API.enterCity(hit.civ, null);
    return true;
  }
  /* Superficie terrestre más realista sobre el material existente: relieve
     más marcado, anisotropía para que no se emborrone en ángulo rasante y
     detalle procedural fino + brillo oceánico inyectados en el shader. */
  function mejorarSuperficieTierra() {
    try {
      var malla = API.globo && API.globo.malla;
      if (!malla || malla.userData.superficieMejorada) return;
      malla.userData.superficieMejorada = true;
      var mat = malla.material;
      mat.bumpScale = 0.42;
      [mat.map, mat.bumpMap, mat.roughnessMap].forEach(function (t) {
        if (t && API.renderer && API.renderer.capabilities) t.anisotropy = Math.min(8, API.renderer.capabilities.getMaxAnisotropy());
      });
      var prev = mat.onBeforeCompile;
      mat.onBeforeCompile = function (shader, renderer) {
        if (prev) prev(shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          ["#include <map_fragment>",
           "float detT = sin(vMapUv.x * 1400.0) * sin(vMapUv.y * 900.0);",
           "diffuseColor.rgb *= 1.0 + detT * 0.035;", // grano fino de terreno
           "float oceanoT = smoothstep(0.55, 0.25, diffuseColor.b - diffuseColor.r);",
           "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 1.0, 1.12), oceanoT * 0.35);"
          ].join("\n"));
      };
      mat.needsUpdate = true;
    } catch (e) { console.warn("[nave] superficie Tierra:", e); }
  }

  function startManualFlight() {
    if (!state.shipGroup || API.getActiveMode() !== "city") {
      var targetCiv = API.getActiveCiv() || (API.CIVILIZATIONS && API.CIVILIZATIONS[0]);
      if (targetCiv && typeof API.enterCity === "function") {
        API.enterCity(targetCiv, null);
        setTimeout(function () {
          if (state.shipGroup && API.getActiveMode() === "city") startManualFlight();
        }, 120);
      }
      return;
    }
    playRocketAudio("launch");
    state.flightMode = "flying";
    API.paused = true; // Nave toma el control de la cámara 3D
    state.shipPos.copy(state.shipGroup.position);
    state.shipPos.y += 4.5;
    state.shipYaw = state.padYaw;
    state.shipPitch = 0.08;
    state.shipRoll = 0;
    state.shipSpeed = 16;

    dom.prompt.classList.remove("show");
    dom.cockpitHud.classList.add("show");
    dom.launchBanner.classList.remove("show");
    dom.flightBar.style.display = "flex";
    if (state.exhaustPts) state.exhaustPts.material.opacity = 0.85;
  }

  function landShipAndExit() {
    state.flightMode = "parked";
    API.paused = false;
    dom.cockpitHud.classList.remove("show");
    dom.launchBanner.classList.remove("show");

    if (state.shipGroup) {
      state.shipGroup.position.copy(state.padPos).add(new THREE.Vector3(0, 0.2, 0));
      state.shipGroup.rotation.set(0, state.padYaw, 0);
    }
    if (state.exhaustPts) state.exhaustPts.material.opacity = 0.0;
    state.thrusters.forEach(function (t) { t.scale.set(0.6, 0.3, 0.6); });

    // Colocar al jugador de pie junto a la rampa de la nave (si está en modo ciudad)
    if (API.getActiveMode() === "city" && state.shipGroup) {
      API.playerState.x = state.padPos.x - 5.2;
      API.playerState.z = state.padPos.z + 2.0;
      API.playerState.y = API.getCityGroundHeight(API.playerState.x, API.playerState.z);
      API.playerState.vy = 0;
      API.playerState.grounded = true;
    }
  }

  function startCinematicLaunch(targetSpace) {
    if (!state.shipGroup || API.getActiveMode() !== "city") {
      triggerWarpToSpace(targetSpace);
      return;
    }
    playRocketAudio("launch");
    state.flightMode = "launching";
    state.launchTime = 0;
    state.launchTarget = targetSpace || "mundos";
    API.paused = true;

    dom.prompt.classList.remove("show");
    dom.cockpitHud.classList.add("show");
    dom.flightBar.style.display = "none";
    dom.launchBanner.classList.add("show");
    dom.launchTitle.textContent = "IGNICIÓN · HORIZONTE-I";
    dom.launchSub.textContent = targetSpace === "localgroup"
      ? "Rumbo: Grupo Local de 6 Galaxias (Salto Intergaláctico)"
      : "Rumbo: Universo Unificado · 45 Mundos Habitables";

    if (state.exhaustPts) state.exhaustPts.material.opacity = 0.95;
  }

  /* ==================== ANIMACIÓN HIPERESPACIAL VELOCIDAD LUZ -> PORTAL ESPACIAL ==================== */
  function triggerWarpToSpace(targetSpace) {
    if (state.warpActive) return;
    state.warpActive = true;
    playRocketAudio("warp");

    var can = dom.warpCanvas;
    var w = can.width = window.innerWidth || 1280;
    var h = can.height = window.innerHeight || 720;
    var ctx = can.getContext("2d");
    can.classList.add("show");

    var stars = [];
    for (var i = 0; i < 240; i++) {
      stars.push({
        x: (Math.random() - 0.5) * w * 1.6,
        y: (Math.random() - 0.5) * h * 1.6,
        z: Math.random() * 1200 + 80
      });
    }

    var startTs = performance.now();
    function frame(now) {
      var p = Math.min(1, (now - startTs) / 1350);
      ctx.fillStyle = "rgba(2, 6, 18, 0.34)";
      ctx.fillRect(0, 0, w, h);

      var speed = 28 + p * 110;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var oz = s.z;
        s.z -= speed;
        if (s.z <= 10) { s.z = 1200; oz = 1200; }
        var sx1 = w * 0.5 + (s.x / oz) * 380;
        var sy1 = h * 0.5 + (s.y / oz) * 380;
        var sx2 = w * 0.5 + (s.x / s.z) * 380;
        var sy2 = h * 0.5 + (s.y / s.z) * 380;
        ctx.strokeStyle = i % 3 === 0 ? "rgba(94,234,212,0.9)" : (i % 5 === 0 ? "rgba(244,196,84,0.85)" : "rgba(219,234,254,0.9)");
        ctx.lineWidth = 1.2 + (1 - s.z / 1200) * 2.4;
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
      }

      if (p < 1) {
        state.warpRaf = requestAnimationFrame(frame);
      } else {
        can.classList.remove("show");
        state.warpActive = false;
        landShipAndExit();
        if (window.GameWorlds) {
          if (targetSpace === "localgroup" && typeof window.GameWorlds.openLocalGroup === "function") {
            window.GameWorlds.openLocalGroup();
          } else {
            window.GameWorlds.open();
          }
        }
      }
    }
    state.warpRaf = requestAnimationFrame(frame);
  }

  /* ==================== BUCLE POR FRAME (NAVE ESTACIONADA, VUELO Y DESPEGUE) ==================== */
  var keysHeld = {};
  window.addEventListener("keydown", function (e) { keysHeld[e.key.toLowerCase()] = true; });
  window.addEventListener("keyup", function (e) { delete keysHeld[e.key.toLowerCase()]; });
  window.addEventListener("blur", function () { keysHeld = {}; });

  // Control de ratón en vuelo manual
  var dragFlight = false, flx = 0, fly = 0;
  window.addEventListener("pointerdown", function (e) {
    if (state.flightMode !== "flying") return;
    if (e.target.closest("#nave-flight-bar")) return;
    dragFlight = true; flx = e.clientX; fly = e.clientY;
  });
  window.addEventListener("pointerup", function () { dragFlight = false; });
  window.addEventListener("pointermove", function (e) {
    if (state.flightMode !== "flying" || !dragFlight) return;
    var dx = e.clientX - flx, dy = e.clientY - fly;
    flx = e.clientX; fly = e.clientY;
    state.shipYaw -= dx * 0.0045;
    state.shipPitch = Math.max(-0.85, Math.min(1.05, state.shipPitch - dy * 0.004));
  });

  function updateExhaust(dt, intensity) {
    if (!state.exhaustPts || !state.exhaustPos) return;
    var pos = state.exhaustPos, vel = state.exhaustVel;
    for (var i = 0; i < pos.length / 3; i++) {
      var i3 = i * 3;
      pos[i3]     += vel[i3] * dt * intensity;
      pos[i3 + 1] += vel[i3 + 1] * dt * intensity;
      pos[i3 + 2] += vel[i3 + 2] * dt * intensity;
      if (pos[i3 + 1] < -9.5) {
        pos[i3] = (Math.random() - 0.5) * 1.4;
        pos[i3 + 1] = 0.2;
        pos[i3 + 2] = 0.6 + (Math.random() - 0.5) * 1.4;
      }
    }
    state.exhaustPts.geometry.attributes.position.needsUpdate = true;
  }

  API.on("onCityEnter", function (civ) {
    spawnShipInCity(civ);
  });

  API.on("onCityExit", function () {
    cleanupCityShip();
  });

  API.on("onInteract", function () {
    if (state.flightMode !== "parked") return true;
    if (state.nearShip) {
      openFlightComputer();
      return true;
    }
    return false;
  });

  API.on("onTick", function (dt, elapsed, mode) {
    // 1. Animar nave miniatura orbitando la Tierra en modo Globo
    if (mode === "globe") {
      if (state.tierra.activa && API.geState) {
        var g = API.geState, kk = keysHeld;
        var gas = (kk["w"] || kk["arrowup"] ? 1 : 0) - (kk["s"] || kk["arrowdown"] ? 1 : 0);
        var giro = (kk["d"] || kk["arrowright"] ? 1 : 0) - (kk["a"] || kk["arrowleft"] ? 1 : 0);
        var sube = (kk[" "] ? 1 : 0) - (kk["q"] || kk["c"] ? 1 : 0);
        state.tierra.rumbo = (state.tierra.rumbo + giro * 55 * dt + 360) % 360;
        var obj = NavTierra.velocidadGrados(!!kk["shift"], gas, g.alt);
        state.tierra.vel += (obj - state.tierra.vel) * Math.min(1, dt * 1.6); // acelera/frena suave, sin golpe
        if (Math.abs(state.tierra.vel) > 0.01) {
          var np = NavTierra.paso(g.lat, g.lon, state.tierra.rumbo, state.tierra.vel * dt);
          g.lat = g.tLat = Math.max(-85, Math.min(85, np.lat));
          g.lon = g.tLon = np.lon;
        }
        g.tAlt = Math.max(10.7, Math.min(30, (g.tAlt || g.alt) + sube * dt * 6));
        g.tHeading = state.tierra.rumbo * Math.PI / 180;
        var hit = NavTierra.civAterrizable(g.lat, g.lon, g.alt, API.CIVILIZATIONS);
        dom.telAlt.textContent = Math.round((g.alt - 10) * 850) + " km";
        dom.telSpd.textContent = Math.round(Math.abs(state.tierra.vel) * 111) + " km/s";
        dom.telZone.textContent = hit ? ("🛬 " + (hit.civ.shortName || hit.civ.name) + " · F estacionarse")
          : (state.tierra.vel > 12 ? "⚡ SÚPER VELOCIDAD" : state.tierra.vel > 4 ? "🔥 TURBO" : "🌍 NAVEGANDO LA TIERRA");
      } else if (state.globeShip) {
        var a = elapsed * 0.32;
        var r = 11.4; // órbita decorativa sobre la superficie (radio Tierra = 10)
        state.globeShip.position.set(Math.cos(a) * r, Math.sin(a * 0.7) * 2.2, Math.sin(a) * r);
        state.globeShip.lookAt(Math.cos(a + 0.1) * r, Math.sin((a + 0.1) * 0.7) * 2.2, Math.sin(a + 0.1) * r);
      }
      return;
    }

    if (mode !== "city" || !state.shipGroup) return;

    // Parpadeo de estroboscopios de navegación
    var blink = (Math.sin(elapsed * 6.0) > 0.2) ? 1.0 : 0.25;
    for (var si = 0; si < state.strobes.length; si++) {
      state.strobes[si].scale.setScalar(blink);
    }

    // MODO ESTACIONADO: detectar cercanía del jugador
    if (state.flightMode === "parked") {
      var pulse = 0.28 + Math.sin(elapsed * 9.0) * 0.08;
      state.thrusters.forEach(function (t) { t.scale.set(0.55, pulse, 0.55); });

      var ps = API.playerState;
      var dist = Math.hypot(ps.x - state.padPos.x, ps.z - state.padPos.z);
      state.nearShip = (dist < 9.2 && !API.paused && API.getCityPlayMode() !== "tour");
      if (dom.prompt) dom.prompt.classList.toggle("show", state.nearShip);
      return;
    }

    // MODO DESPEGUE CINEMATOGRÁFICO AL ESPACIO
    if (state.flightMode === "launching") {
      state.launchTime += dt;
      var t = state.launchTime;
      var climb = Math.pow(Math.max(0, t - 0.35), 2.35) * 16.0;
      var curY = state.padPos.y + 0.2 + climb;
      var shake = Math.max(0, 1 - t * 0.32) * 0.35;

      state.shipGroup.position.set(
        state.padPos.x + (Math.random() - 0.5) * shake,
        curY,
        state.padPos.z + (Math.random() - 0.5) * shake
      );
      state.shipGroup.rotation.set(Math.min(0.65, t * 0.18), state.padYaw, 0);

      // Llamas al máximo
      var jet = 1.4 + Math.sin(elapsed * 28.0) * 0.3;
      state.thrusters.forEach(function (th) { th.scale.set(1.2, jet * 1.6, 1.2); });
      updateExhaust(dt, 1.8);

      // Cámara cinematográfica siguiendo el cohete mientras sube sobre la ciudad
      var camBack = 14 + t * 4.5;
      API.cityCamera.position.set(
        state.padPos.x + Math.sin(state.padYaw) * camBack + (Math.random() - 0.5) * shake * 0.7,
        curY - 1.5 + Math.min(8, t * 2),
        state.padPos.z + Math.cos(state.padYaw) * camBack
      );
      API.cityCamera.lookAt(state.shipGroup.position.x, state.shipGroup.position.y + 1.5, state.shipGroup.position.z);

      // Telemetría de despegue
      var altKm = climb < 40 ? (Math.round(climb) + " m") : ((climb * 0.85).toFixed(1) + " km");
      dom.telAlt.textContent = altKm;
      dom.telSpd.textContent = Math.round(climb * 145) + " km/h";
      dom.telZone.textContent = t > 1.8 ? "ESCAPE ATMOSFÉRICO" : "IGNICIÓN";
      if (t > 1.6) {
        dom.launchTitle.textContent = "⚡ SALTO HIPERESPACIAL";
      }

      if (t >= 2.75 && !state.warpActive) {
        triggerWarpToSpace(state.launchTarget);
      }
      return;
    }

    // MODO VUELO LIBRE MANUAL SOBRE LA TIERRA
    if (state.flightMode === "flying") {
      var k = keysHeld;
      var boost = !!k["shift"];
      var fwd = (k["w"] || k["arrowup"] ? 1 : 0) - (k["s"] || k["arrowdown"] ? 1 : 0);
      var turn = (k["a"] || k["arrowleft"] ? 1 : 0) - (k["d"] || k["arrowright"] ? 1 : 0);
      var vert = (k[" "] ? 1 : 0) - (k["q"] || k["c"] ? 1 : 0);

      state.shipYaw += turn * 1.45 * dt;
      var targetRoll = turn * 0.42;
      state.shipRoll += (targetRoll - state.shipRoll) * Math.min(1, dt * 6);

      var superVel = boost && fwd > 0 && state.shipPos.y > 60; // súper velocidad por el planeta en altura
      var targetSpd = superVel ? 240 : boost ? 78 : (fwd > 0 ? 44 : (fwd < 0 ? -12 : 14));
      state.shipSpeed += (targetSpd - state.shipSpeed) * Math.min(1, dt * 3.5);

      var fx = -Math.sin(state.shipYaw) * Math.cos(state.shipPitch);
      var fy = Math.sin(state.shipPitch);
      var fz = -Math.cos(state.shipYaw) * Math.cos(state.shipPitch);

      // Sin caja ±240 m: se puede seguir volando lejos de la ciudad; solo un
      // límite blando muy amplio para no perder la nave en el vacío.
      state.shipPos.x = Math.max(-1600, Math.min(1600, state.shipPos.x + fx * state.shipSpeed * dt));
      state.shipPos.z = Math.max(-1600, Math.min(1600, state.shipPos.z + fz * state.shipSpeed * dt));
      var gH = API.getCityGroundHeight(state.shipPos.x, state.shipPos.z);
      state.shipPos.y = Math.max(gH + 2.5, state.shipPos.y + (fy * state.shipSpeed + vert * (boost ? 36 : 20)) * dt);

      state.shipGroup.position.copy(state.shipPos);
      state.shipGroup.rotation.order = "YXZ";
      state.shipGroup.rotation.set(state.shipPitch, state.shipYaw, state.shipRoll);

      var jetScale = boost ? 1.85 : (fwd > 0 ? 1.05 : 0.45);
      state.thrusters.forEach(function (th) { th.scale.set(boost ? 1.15 : 0.85, jetScale + Math.sin(elapsed * 24) * 0.15, boost ? 1.15 : 0.85); });
      updateExhaust(dt, boost ? 2.0 : 0.8);

      // Cámara persecución dinámica detrás de la nave
      var camDist = superVel ? 22 : boost ? 14.5 : 12.2;
      var cx = state.shipPos.x + Math.sin(state.shipYaw) * camDist;
      var cy = state.shipPos.y + 4.0 - Math.sin(state.shipPitch) * 4.5;
      var cz = state.shipPos.z + Math.cos(state.shipYaw) * camDist;
      API.cityCamera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 7.5));
      API.cityCamera.lookAt(state.shipPos.x + fx * 18, state.shipPos.y + 1.4 + fy * 12, state.shipPos.z + fz * 18);

      var altM = Math.max(0, Math.round(state.shipPos.y));
      dom.telAlt.textContent = altM + " m";
      dom.telSpd.textContent = Math.round(Math.abs(state.shipSpeed) * 18) + " km/h";
      dom.telZone.textContent = superVel ? "⚡ SÚPER VELOCIDAD" : (boost ? "🔥 TURBO PLASMA" : "VUELO ATMOSFÉRICO");
      // Ya NO expulsa al espacio por subir: navegar la Tierra es continuo.
      // El salto hiperespacial queda solo en la tecla H / botón de Mundos.
      if (state.shipPos.y > 420) state.shipPos.y = 420; // techo blando de crucero
    }
  });

  /* ==================== API PÚBLICA window.GameShip ==================== */
  window.GameShip = {
    openFlightComputer: openFlightComputer,
    startManualFlight: startManualFlight,
    launchToSpace: startCinematicLaunch,
    land: landShipAndExit,
    getFlightMode: function () { return state.flightMode; },
    isFlying: function () { return state.flightMode !== "parked"; },
    isModalOpen: function () { return !!state.modalOpen; },
    isNearShip: function () { return !!state.nearShip; },
    getPadPos: function () { return state.shipGroup ? { x: state.padPos.x, y: state.padPos.y, z: state.padPos.z, yaw: state.padYaw } : null; },
    getShipPos: function () {
      if (!state.shipGroup) return null;
      var p = state.flightMode === "launching" ? state.shipGroup.position : (state.flightMode === "flying" ? state.shipPos : state.padPos);
      return { x: p.x, y: p.y, z: p.z, yaw: state.flightMode === "flying" ? state.shipYaw : state.padYaw };
    },
    getLandingPads: function () { return LANDING_PADS; },
    navegarTierra: startEarthNavigation,
    detenerNavegacionTierra: stopEarthNavigation,
    aterrizarEnCivilizacion: landOnNearestCiv,
    navegandoTierra: function () { return !!state.tierra.activa; },
    NavTierra: NavTierra
  };

  injectStyles();
  buildUI();
  buildGlobeOrbitShip();
})();

(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  // ============================================================================
  // Utilidades deterministas, texturas PBR procedurales y helpers de terreno
  // ============================================================================

  function hashString(str) {
    var s = String(str || "sgr-default");
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt === "function") {
      var y = getHeightAt(x, z);
      if (typeof y === "number" && isFinite(y)) return y;
    }
    return 0;
  }

  function makeCanvasTexture(THREE, kind, c1, c2, repeatX, repeatY, isColor) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");

    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, size, size);

    if (kind === "basalt") {
      for (var i = 0; i < 420; i++) {
        var x = (i * 73) % size;
        var y = (i * 137) % size;
        var w = 6 + (i % 18);
        var h = 4 + ((i * 3) % 14);
        ctx.fillStyle = i % 3 === 0 ? c2 : "rgba(255,255,255,0.04)";
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeStyle = c2;
      ctx.lineWidth = 2;
      for (var k = 0; k < 14; k++) {
        ctx.beginPath();
        var sx = (k * 47) % size;
        var sy = (k * 89) % size;
        ctx.moveTo(sx, sy);
        ctx.lineTo((sx + 40) % size, (sy + 26) % size);
        ctx.lineTo((sx + 68) % size, (sy + 60) % size);
        ctx.stroke();
      }
    } else if (kind === "lava") {
      var grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, c1);
      grad.addColorStop(0.5, c2);
      grad.addColorStop(1, c1);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      for (var lv = 0; lv < 90; lv++) {
        ctx.fillStyle = lv % 2 === 0 ? "rgba(255,230,120,0.35)" : "rgba(90,10,0,0.45)";
        ctx.beginPath();
        ctx.arc((lv * 53) % size, (lv * 97) % size, 4 + (lv % 14), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === "sandstone") {
      for (var row = 0; row < size; row += 8) {
        ctx.fillStyle = row % 16 === 0 ? c2 : "rgba(255,245,210,0.12)";
        ctx.fillRect(0, row, size, 3 + (row % 5));
      }
      for (var g = 0; g < 300; g++) {
        ctx.fillStyle = g % 2 === 0 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.07)";
        ctx.fillRect((g * 31) % size, (g * 71) % size, 2, 2);
      }
    } else if (kind === "ice") {
      var ig = ctx.createLinearGradient(0, 0, size, size);
      ig.addColorStop(0, c1);
      ig.addColorStop(1, c2);
      ctx.fillStyle = ig;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1.5;
      for (var f = 0; f < 26; f++) {
        ctx.beginPath();
        var fx = (f * 37) % size;
        var fy = (f * 61) % size;
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + ((f % 2 === 0 ? 1 : -1) * 48), fy + 42);
        ctx.stroke();
      }
    } else if (kind === "tech") {
      ctx.strokeStyle = c2;
      ctx.lineWidth = 2;
      var step = 32;
      for (var gx = 0; gx < size; gx += step) {
        for (var gy = 0; gy < size; gy += step) {
          ctx.strokeRect(gx + 2, gy + 2, step - 4, step - 4);
          if ((gx + gy) % 64 === 0) {
            ctx.fillStyle = "rgba(255,255,255,0.08)";
            ctx.fillRect(gx + 6, gy + 6, step - 12, step - 12);
          }
        }
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 2, repeatY || 2);
    if (isColor && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  }

  function addMesh(parent, geo, mat, x, y, z, rx, ry, rz, cast, receive) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = cast !== false;
    m.receiveShadow = receive !== false;
    parent.add(m);
    return m;
  }

  function addAnchoredCyl(parent, THREE, mat, rTop, rBot, height, x, z, getHeightAt, sink, segs, yExtra) {
    var gy = safeHeight(getHeightAt, x, z);
    var s = sink != null ? sink : 1.5;
    var totalH = height + s;
    var geo = new THREE.CylinderGeometry(rTop, rBot, totalH, segs || 8);
    var cy = gy - s + totalH * 0.5 + (yExtra || 0);
    return addMesh(parent, geo, mat, x, cy, z, 0, 0, 0, true, true);
  }

  function addAnchoredBox(parent, THREE, mat, w, h, d, x, z, getHeightAt, sink, ry, yExtra) {
    var gy = safeHeight(getHeightAt, x, z);
    var s = sink != null ? sink : 1.2;
    var totalH = h + s;
    var geo = new THREE.BoxGeometry(w, totalH, d);
    var cy = gy - s + totalH * 0.5 + (yExtra || 0);
    return addMesh(parent, geo, mat, x, cy, z, 0, ry || 0, 0, true, true);
  }

  function addPointLight(parent, THREE, color, intensity, distance, x, y, z) {
    var l = new THREE.PointLight(color, intensity, distance, 1.6);
    l.position.set(x, y, z);
    l.castShadow = false;
    parent.add(l);
    return l;
  }

  function addBridgeSpan(parent, THREE, matDeck, matRail, p1, p2, width) {
    var dx = p2.x - p1.x;
    var dy = p2.y - p1.y;
    var dz = p2.z - p1.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.1) return null;

    var group = new THREE.Group();
    group.position.set((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, (p1.z + p2.z) * 0.5);
    group.lookAt(p2.x, p2.y, p2.z);

    var deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.45, len), matDeck);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    if (matRail) {
      var railGeo = new THREE.BoxGeometry(0.18, 0.65, len);
      var rL = new THREE.Mesh(railGeo, matRail);
      rL.position.set(-width * 0.46, 0.5, 0);
      var rR = new THREE.Mesh(railGeo, matRail);
      rR.position.set(width * 0.46, 0.5, 0);
      group.add(rL, rR);
    }

    parent.add(group);
    return group;
  }

  // ============================================================================
  // 1. sgr-ignis — Forja de Obsidiana y Magma
  // ============================================================================
  window.PlanetCivilizations["sgr-ignis"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0);

    var basaltTex = makeCanvasTexture(THREE, "basalt", "#18141c", "#ff5500", 3, 3, true);
    var basaltBump = makeCanvasTexture(THREE, "basalt", "#303030", "#ffffff", 3, 3, false);
    var lavaTex = makeCanvasTexture(THREE, "lava", "#b31b00", "#ffae00", 2, 2, true);
    var goldTex = makeCanvasTexture(THREE, "tech", "#b87314", "#ffd166", 2, 2, true);

    var matObsidian = new THREE.MeshStandardMaterial({
      map: basaltTex,
      bumpMap: basaltBump,
      bumpScale: 0.35,
      color: 0x26202b,
      roughness: 0.72,
      metalness: 0.35
    });
    var matForgeBronze = new THREE.MeshStandardMaterial({
      map: goldTex,
      color: 0xd4882a,
      roughness: 0.32,
      metalness: 0.85
    });
    var matMagma = new THREE.MeshStandardMaterial({
      map: lavaTex,
      color: 0xff4500,
      emissive: 0xff5500,
      emissiveMap: lavaTex,
      emissiveIntensity: 2.1,
      roughness: 0.4
    });
    var matGoldFire = new THREE.MeshStandardMaterial({
      color: 0xffbe33,
      emissive: 0xff8800,
      emissiveIntensity: 1.8,
      roughness: 0.25,
      metalness: 0.8
    });

    // Caldera central de lava y anillo de obsidiana
    addMesh(root, new THREE.CylinderGeometry(9.5, 9.5, 0.35, 24), matMagma, 0, baseY + 0.1, 0, 0, 0, 0, false, true);
    addMesh(root, new THREE.TorusGeometry(9.8, 1.1, 10, 24), matObsidian, 0, baseY + 0.45, 0, Math.PI * 0.5, 0, 0);

    // Crisol central escalonado con anillos de fuego dorado
    addAnchoredCyl(root, THREE, matObsidian, 3.6, 4.8, 3.2, 0, 0, getHeightAt, 2.0, 8);
    addAnchoredCyl(root, THREE, matForgeBronze, 2.4, 3.0, 4.4, 0, 0, getHeightAt, 1.0, 8);
    addMesh(root, new THREE.CylinderGeometry(1.5, 2.1, 1.4, 8), matObsidian, 0, baseY + 4.8, 0);

    // Núcleo incandescente y tres anillos de fuego dorado
    addMesh(root, new THREE.OctahedronGeometry(1.45, 1), matGoldFire, 0, baseY + 7.6, 0);
    addMesh(root, new THREE.TorusGeometry(3.4, 0.22, 10, 32), matGoldFire, 0, baseY + 7.6, 0, 0.45, 0.3, 0);
    addMesh(root, new THREE.TorusGeometry(4.4, 0.18, 10, 32), matGoldFire, 0, baseY + 7.6, 0, -0.55, 0.8, 0.2);
    addMesh(root, new THREE.TorusGeometry(5.3, 0.14, 10, 32), matForgeBronze, 0, baseY + 7.6, 0, Math.PI * 0.5, 0, 0);
    addPointLight(root, THREE, 0xff6a00, 4.5, 38, 0, baseY + 8.5, 0);

    // 4 canales radiales de lava y puentes de obsidiana sobre ellos
    var dirs = [
      { dx: 1, dz: 0, ry: 0 },
      { dx: -1, dz: 0, ry: 0 },
      { dx: 0, dz: 1, ry: Math.PI * 0.5 },
      { dx: 0, dz: -1, ry: Math.PI * 0.5 }
    ];
    for (var i = 0; i < dirs.length; i++) {
      var d = dirs[i];
      var cx = d.dx * 17;
      var cz = d.dz * 17;
      var cy = safeHeight(getHeightAt, cx, cz);
      addMesh(root, new THREE.BoxGeometry(16, 0.25, 3.2), matMagma, cx, cy + 0.12, cz, 0, d.ry, 0, false, true);

      // Puente arqueado cruzando el canal a r = 13.5
      var bx = d.dx * 13.5;
      var bz = d.dz * 13.5;
      var by = safeHeight(getHeightAt, bx, bz);
      var perpX = -d.dz;
      var perpZ = d.dx;
      var pA = new THREE.Vector3(bx + perpX * 3.8, by + 1.2, bz + perpZ * 3.8);
      var pMid = new THREE.Vector3(bx, by + 2.4, bz);
      var pB = new THREE.Vector3(bx - perpX * 3.8, by + 1.2, bz - perpZ * 3.8);
      addBridgeSpan(root, THREE, matObsidian, matGoldFire, pA, pMid, 2.8);
      addBridgeSpan(root, THREE, matObsidian, matGoldFire, pMid, pB, 2.8);
      addAnchoredBox(root, THREE, matObsidian, 1.6, 1.5, 3.2, pA.x, pA.z, getHeightAt, 1.5, d.ry);
      addAnchoredBox(root, THREE, matObsidian, 1.6, 1.5, 3.2, pB.x, pB.z, getHeightAt, 1.5, d.ry);
    }

    // 4 torres extractoras geotérmicas en las diagonales
    var towers = [
      [16, 16],
      [-16, 16],
      [16, -16],
      [-16, -16]
    ];
    for (var t = 0; t < towers.length; t++) {
      var tx = towers[t][0];
      var tz = towers[t][1];
      var ty = safeHeight(getHeightAt, tx, tz);
      addAnchoredCyl(root, THREE, matObsidian, 1.8, 3.0, 11.5, tx, tz, getHeightAt, 2.5, 6);
      addMesh(root, new THREE.CylinderGeometry(2.2, 2.2, 1.2, 6), matForgeBronze, tx, ty + 8.5, tz);
      addMesh(root, new THREE.CylinderGeometry(0.55, 0.55, 13.0, 8), matMagma, tx, ty + 6.5, tz);
      addMesh(root, new THREE.TorusGeometry(2.5, 0.2, 8, 20), matGoldFire, tx, ty + 11.8, tz, Math.PI * 0.5, 0, 0);
      addMesh(root, new THREE.ConeGeometry(1.1, 3.0, 6), matForgeBronze, tx, ty + 13.5, tz);
      addPointLight(root, THREE, 0xff4800, 2.4, 24, tx, ty + 12.2, tz);
    }

    // Muralla exterior octogonal de monolitos volcánicos
    for (var m = 0; m < 16; m++) {
      var ang = (m / 16) * Math.PI * 2;
      var mx = Math.cos(ang) * 24;
      var mz = Math.sin(ang) * 24;
      var h = m % 2 === 0 ? 6.5 : 4.2;
      addAnchoredBox(root, THREE, matObsidian, 2.2, h, 1.6, mx, mz, getHeightAt, 2.0, -ang);
      if (m % 2 === 0) {
        var my = safeHeight(getHeightAt, mx, mz);
        addMesh(root, new THREE.OctahedronGeometry(0.55, 0), matGoldFire, mx, my + h + 0.8, mz);
      }
    }
  };

  // ============================================================================
  // 2. sgr-arenis — Templos de las Velas de Arena (Desierto Extremo)
  // ============================================================================
  window.PlanetCivilizations["sgr-arenis"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0);

    var sandTex = makeCanvasTexture(THREE, "sandstone", "#d9a05b", "#9e6324", 3, 3, true);
    var sandBump = makeCanvasTexture(THREE, "sandstone", "#666666", "#ffffff", 3, 3, false);
    var sailTex = makeCanvasTexture(THREE, "tech", "#f4e1b8", "#d49b38", 2, 2, true);

    var matSandstone = new THREE.MeshStandardMaterial({
      map: sandTex,
      bumpMap: sandBump,
      bumpScale: 0.3,
      color: 0xe0a960,
      roughness: 0.82,
      metalness: 0.08
    });
    var matGoldTrim = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      roughness: 0.28,
      metalness: 0.86
    });
    var matSail = new THREE.MeshStandardMaterial({
      map: sailTex,
      color: 0xffe8b5,
      emissive: 0x664010,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.25,
      side: THREE.DoubleSide
    });
    var matRune = new THREE.MeshStandardMaterial({
      color: 0x38f2d4,
      emissive: 0x1ae5be,
      emissiveIntensity: 1.7,
      roughness: 0.2
    });

    // Santuario central semi-enterrado con terrazas y altar solar
    addAnchoredCyl(root, THREE, matSandstone, 9.5, 11.0, 1.4, 0, 0, getHeightAt, 1.8, 12, -0.4);
    addAnchoredCyl(root, THREE, matSandstone, 6.2, 7.2, 1.8, 0, 0, getHeightAt, 1.6, 8, -0.2);
    addAnchoredCyl(root, THREE, matGoldTrim, 2.2, 2.8, 2.2, 0, 0, getHeightAt, 1.0, 8);
    addMesh(root, new THREE.TorusGeometry(2.6, 0.16, 10, 28), matGoldTrim, 0, baseY + 3.8, 0, 0.3, 0.5, 0);
    addMesh(root, new THREE.OctahedronGeometry(0.95, 0), matRune, 0, baseY + 3.8, 0);
    addPointLight(root, THREE, 0xffb703, 3.2, 34, 0, baseY + 5.2, 0);

    // 4 arcos monumentales de arenisca dorada
    for (var a = 0; a < 4; a++) {
      var ang = (a / 4) * Math.PI * 2 + Math.PI * 0.25;
      var ax = Math.cos(ang) * 11.5;
      var az = Math.sin(ang) * 11.5;
      var ay = safeHeight(getHeightAt, ax, az);

      var archGroup = new THREE.Group();
      archGroup.position.set(ax, ay, az);
      archGroup.rotation.y = -ang + Math.PI * 0.5;
      root.add(archGroup);

      addMesh(archGroup, new THREE.BoxGeometry(1.6, 6.5, 1.6), matSandstone, -3.2, 2.5, 0);
      addMesh(archGroup, new THREE.BoxGeometry(1.6, 6.5, 1.6), matSandstone, 3.2, 2.5, 0);
      addMesh(archGroup, new THREE.TorusGeometry(3.2, 0.72, 8, 18, Math.PI), matSandstone, 0, 5.5, 0);
      addMesh(archGroup, new THREE.BoxGeometry(0.9, 0.9, 1.8), matGoldTrim, 0, 8.7, 0);
    }

    // 6 velas textiles/metálicas que captan el viento estelar
    for (var s = 0; s < 6; s++) {
      var sang = (s / 6) * Math.PI * 2;
      var sr = 17.5;
      var sx = Math.cos(sang) * sr;
      var sz = Math.sin(sang) * sr;
      var sy = safeHeight(getHeightAt, sx, sz);

      // Mástil inclinado por el viento
      var mast = addAnchoredCyl(root, THREE, matGoldTrim, 0.24, 0.45, 14.0, sx, sz, getHeightAt, 2.0, 8);
      mast.rotation.z = 0.14;
      mast.rotation.y = -sang;

      // Vela curva (cilindro abierto de arco 110°)
      var sailGeo = new THREE.CylinderGeometry(4.2, 4.2, 10.5, 12, 1, true, -0.9, 1.8);
      var sail = addMesh(root, sailGeo, matSail, sx, sy + 7.2, sz, 0.08, -sang + Math.PI * 0.5, 0.12);
      sail.castShadow = true;

      // Tensor inferior
      addMesh(root, new THREE.BoxGeometry(0.25, 0.25, 4.2), matGoldTrim, sx, sy + 2.2, sz, 0, -sang, 0);
    }

    // 8 obeliscos y monolitos esculpidos por el viento en el perímetro
    for (var o = 0; o < 8; o++) {
      var oang = (o / 8) * Math.PI * 2 + 0.2;
      var or = o % 2 === 0 ? 22.5 : 14.5;
      var ox = Math.cos(oang) * or;
      var oz = Math.sin(oang) * or;
      var oy = safeHeight(getHeightAt, ox, oz);
      var oh = o % 2 === 0 ? 8.5 : 5.4;

      addAnchoredCyl(root, THREE, matSandstone, 0.65, 1.25, oh, ox, oz, getHeightAt, 1.8, 4);
      addMesh(root, new THREE.ConeGeometry(0.85, 1.8, 4), matGoldTrim, ox, oy + oh + 0.85, oz, 0, Math.PI * 0.25, 0);
      addMesh(root, new THREE.BoxGeometry(0.25, 2.0, 1.45), matRune, ox, oy + oh * 0.55, oz, 0, -oang, 0);
    }
  };

  // ============================================================================
  // 3. sgr-oceanus — Cúpulas Abisales Bioluminiscentes
  // ============================================================================
  window.PlanetCivilizations["sgr-oceanus"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0);

    var hullTex = makeCanvasTexture(THREE, "tech", "#122b3d", "#00f5d4", 3, 3, true);
    var rockTex = makeCanvasTexture(THREE, "basalt", "#0c1824", "#1b4965", 2, 2, true);

    var matHull = new THREE.MeshStandardMaterial({
      map: hullTex,
      color: 0x224a63,
      roughness: 0.35,
      metalness: 0.78
    });
    var matBioCyan = new THREE.MeshStandardMaterial({
      color: 0x00f5d4,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.9,
      roughness: 0.2
    });
    var matDomeGlass = new THREE.MeshStandardMaterial({
      color: 0x72efdd,
      emissive: 0x0b525b,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.46,
      roughness: 0.12,
      metalness: 0.25
    });
    var matSpire = new THREE.MeshStandardMaterial({
      map: rockTex,
      color: 0x132a3a,
      roughness: 0.85,
      metalness: 0.2
    });

    function buildDome(x, z, radius) {
      var dy = safeHeight(getHeightAt, x, z);
      // Pilotes profundos hasta el lecho oceánico
      addAnchoredCyl(root, THREE, matHull, radius * 0.95, radius * 1.15, 3.5, x, z, getHeightAt, 4.5, 12);
      addMesh(root, new THREE.TorusGeometry(radius * 0.98, 0.28, 10, 28), matBioCyan, x, dy + 1.4, z, Math.PI * 0.5, 0, 0);
      addMesh(root, new THREE.SphereGeometry(radius, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), matDomeGlass, x, dy + 1.4, z);

      // Núcleo bioluminiscente interior
      addMesh(root, new THREE.CylinderGeometry(radius * 0.28, radius * 0.4, radius * 0.65, 8), matBioCyan, x, dy + 2.2, z);
      // Costillas metálicas del domo
      for (var r = 0; r < 3; r++) {
        addMesh(root, new THREE.TorusGeometry(radius * 1.01, 0.12, 6, 24, Math.PI), matHull, x, dy + 1.4, z, 0, (r / 3) * Math.PI, 0);
      }
      return new THREE.Vector3(x, dy + 1.6, z);
    }

    // Domo central principal
    var centerPos = buildDome(0, 0, 7.0);
    addPointLight(root, THREE, 0x00f5d4, 3.8, 36, 0, baseY + 6.5, 0);

    // 4 domos satélite conectados por tubos luminosos azul-turquesa
    var satellites = [
      [15, 8, 4.2],
      [-15, 8, 4.2],
      [11, -14, 3.8],
      [-11, -14, 3.8]
    ];
    for (var s = 0; s < satellites.length; s++) {
      var sx = satellites[s][0];
      var sz = satellites[s][1];
      var sr = satellites[s][2];
      var satPos = buildDome(sx, sz, sr);

      // Tubo luminoso de conexión entre centro y satélite
      var dx = satPos.x - centerPos.x;
      var dy = satPos.y - centerPos.y;
      var dz = satPos.z - centerPos.z;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var tubeGroup = new THREE.Group();
      tubeGroup.position.set((centerPos.x + satPos.x) * 0.5, (centerPos.y + satPos.y) * 0.5, (centerPos.z + satPos.z) * 0.5);
      tubeGroup.lookAt(satPos.x, satPos.y, satPos.z);

      var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, dist - 5.0, 12), matDomeGlass);
      tube.rotation.x = Math.PI * 0.5;
      var core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, dist - 5.0, 8), matBioCyan);
      core.rotation.x = Math.PI * 0.5;
      tubeGroup.add(tube, core);

      for (var k = -2; k <= 2; k++) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 6, 16), matHull);
        ring.position.z = k * 2.2;
        tubeGroup.add(ring);
      }
      root.add(tubeGroup);
    }

    // 5 agujas hidrotermales alrededor del complejo
    var vents = [
      [22, -4],
      [-22, -4],
      [0, 21],
      [20, 18],
      [-20, 18]
    ];
    for (var v = 0; v < vents.length; v++) {
      var vx = vents[v][0];
      var vz = vents[v][1];
      var vy = safeHeight(getHeightAt, vx, vz);
      addAnchoredCyl(root, THREE, matSpire, 0.65, 2.2, 9.5, vx, vz, getHeightAt, 4.0, 7);
      addMesh(root, new THREE.CylinderGeometry(0.42, 0.6, 1.2, 7), matBioCyan, vx, vy + 9.2, vz);
    }

    // 3 faros abisales elevados
    for (var f = 0; f < 3; f++) {
      var fang = (f / 3) * Math.PI * 2 + 0.5;
      var fx = Math.cos(fang) * 24;
      var fz = Math.sin(fang) * 24;
      var fy = safeHeight(getHeightAt, fx, fz);
      addAnchoredCyl(root, THREE, matHull, 0.55, 1.35, 14.5, fx, fz, getHeightAt, 4.0, 8);
      addMesh(root, new THREE.OctahedronGeometry(1.1, 0), matBioCyan, fx, fy + 15.2, fz);
      addMesh(root, new THREE.TorusGeometry(1.7, 0.14, 8, 20), matBioCyan, fx, fy + 15.2, fz, Math.PI * 0.35, f, 0);
      addPointLight(root, THREE, 0x00bbf9, 2.4, 28, fx, fy + 15.5, fz);
    }
  };

  // ============================================================================
  // 4. sgr-glacies — Catedral Glacial de Auroras
  // ============================================================================
  window.PlanetCivilizations["sgr-glacies"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0);

    var iceTex = makeCanvasTexture(THREE, "ice", "#90e0ef", "#caf0f8", 2, 2, true);
    var iceBump = makeCanvasTexture(THREE, "ice", "#606060", "#ffffff", 2, 2, false);

    var matIce = new THREE.MeshStandardMaterial({
      map: iceTex,
      bumpMap: iceBump,
      bumpScale: 0.25,
      color: 0xa8e6ff,
      emissive: 0x0a3d62,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
      roughness: 0.14,
      metalness: 0.22
    });
    var matCrystal = new THREE.MeshStandardMaterial({
      color: 0xdaf4ff,
      emissive: 0x48cae4,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.85,
      roughness: 0.08,
      metalness: 0.35
    });
    var matAuroraGreen = new THREE.MeshStandardMaterial({
      color: 0x00ff9d,
      emissive: 0x00ff9d,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide
    });
    var matAuroraViolet = new THREE.MeshStandardMaterial({
      color: 0xb5179e,
      emissive: 0x9d4edd,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide
    });

    // Basamento octogonal de hielo
    addAnchoredCyl(root, THREE, matIce, 10.5, 12.0, 2.2, 0, 0, getHeightAt, 2.0, 8);

    // Nave central de la catedral y aguja principal translúcida
    addMesh(root, new THREE.CylinderGeometry(5.2, 6.2, 10.0, 8), matIce, 0, baseY + 6.5, 0);
    addMesh(root, new THREE.ConeGeometry(5.6, 11.5, 8), matCrystal, 0, baseY + 17.0, 0);
    addMesh(root, new THREE.OctahedronGeometry(1.3, 0), matAuroraGreen, 0, baseY + 23.8, 0);
    addPointLight(root, THREE, 0x00ff9d, 3.2, 34, 0, baseY + 18.0, 0);

    // 8 arbotantes de cristal radiales (contrafuertes volados)
    for (var b = 0; b < 8; b++) {
      var bang = (b / 8) * Math.PI * 2;
      var px = Math.cos(bang) * 11.5;
      var pz = Math.sin(bang) * 11.5;
      var py = safeHeight(getHeightAt, px, pz);

      // Pilar exterior
      addAnchoredCyl(root, THREE, matIce, 0.75, 1.1, 8.0, px, pz, getHeightAt, 2.0, 6);
      addMesh(root, new THREE.ConeGeometry(0.95, 2.6, 6), matCrystal, px, py + 8.8, pz);

      // Arco arbotante inclinado hacia la nave
      var midX = Math.cos(bang) * 8.2;
      var midZ = Math.sin(bang) * 8.2;
      addMesh(
        root,
        new THREE.BoxGeometry(0.65, 0.85, 6.8),
        matCrystal,
        midX,
        (py + baseY) * 0.5 + 8.6,
        midZ,
        0.38,
        -bang + Math.PI * 0.5,
        0
      );
    }

    // 6 prismas altos proyectando haces luminosos de aurora verde y violeta hacia el cielo
    for (var p = 0; p < 6; p++) {
      var pang = (p / 6) * Math.PI * 2 + Math.PI / 6;
      var pr = 17.5;
      var ppx = Math.cos(pang) * pr;
      var ppz = Math.sin(pang) * pr;
      var ppy = safeHeight(getHeightAt, ppx, ppz);
      var isGreen = p % 2 === 0;
      var beamMat = isGreen ? matAuroraGreen : matAuroraViolet;

      addAnchoredCyl(root, THREE, matCrystal, 1.1, 1.6, 9.5, ppx, ppz, getHeightAt, 2.0, 3);
      addMesh(root, new THREE.OctahedronGeometry(1.1, 0), beamMat, ppx, ppy + 10.6, ppz);

      // Haz de aurora ascendente hacia el cielo
      addMesh(root, new THREE.CylinderGeometry(1.8, 0.45, 34.0, 10, 1, true), beamMat, ppx, ppy + 28.0, ppz, 0, 0, 0, false, false);
      addPointLight(root, THREE, isGreen ? 0x00ff9d : 0x9d4edd, 2.2, 26, ppx, ppy + 11.5, ppz);
    }

    // Cinta/corona de aurora flotante sobre la catedral
    addMesh(root, new THREE.TorusGeometry(14.0, 0.65, 6, 36), matAuroraGreen, 0, baseY + 26.5, 0, Math.PI * 0.48, 0.15, 0, false, false);
    addMesh(root, new THREE.TorusGeometry(16.5, 0.5, 6, 36), matAuroraViolet, 0, baseY + 28.5, 0, Math.PI * 0.52, -0.18, 0, false, false);
  };

  // ============================================================================
  // 5. _default — Generador Procedural Universal de Civilizaciones
  // ============================================================================
  window.PlanetCivilizations._default = function (root, THREE, planet, getHeightAt) {
    var idOrName = (planet && (planet.id || planet.name)) || "procedural-world";
    var seed = hashString(idOrName);
    var rng = createRng(seed);

    var rawType = ((planet && planet.surfaceType) || "rocky").toLowerCase();
    var biome = "rocky";
    if (rawType.indexOf("volc") >= 0 || rawType.indexOf("lava") >= 0 || rawType.indexOf("magma") >= 0) {
      biome = "volcanic";
    } else if (rawType.indexOf("ice") >= 0 || rawType.indexOf("icy") >= 0 || rawType.indexOf("glac") >= 0 || rawType.indexOf("hielo") >= 0 || rawType.indexOf("helad") >= 0) {
      biome = "icy";
    } else if (rawType.indexOf("ocean") >= 0 || rawType.indexOf("water") >= 0 || rawType.indexOf("aqua") >= 0 || rawType.indexOf("hyc") >= 0 || rawType.indexOf("hic") >= 0) {
      biome = "ocean";
    } else if (rawType.indexOf("gas") >= 0 || rawType.indexOf("cloud") >= 0 || rawType.indexOf("storm") >= 0) {
      biome = "gas";
    } else if (rawType.indexOf("desert") >= 0 || rawType.indexOf("sand") >= 0 || rawType.indexOf("aren") >= 0 || rawType.indexOf("arid") >= 0) {
      biome = "desert";
    }

    var baseHex = (planet && planet.color) || "#6c757d";
    var accentHex = (planet && planet.accent) || "#00e5ff";

    var colPrimary = new THREE.Color(baseHex);
    var colDark = colPrimary.clone().multiplyScalar(0.45);
    var colAccent = new THREE.Color(accentHex);

    var texKind = biome === "volcanic" ? "basalt" : biome === "icy" ? "ice" : biome === "desert" ? "sandstone" : "tech";
    var surfTex = makeCanvasTexture(THREE, texKind, "#" + colDark.getHexString(), "#" + colAccent.getHexString(), 3, 3, true);

    var matPrimary = new THREE.MeshStandardMaterial({
      map: surfTex,
      color: colPrimary,
      roughness: biome === "icy" ? 0.2 : 0.68,
      metalness: biome === "gas" || biome === "ocean" ? 0.65 : 0.3,
      transparent: biome === "icy",
      opacity: biome === "icy" ? 0.84 : 1.0
    });
    var matTrim = new THREE.MeshStandardMaterial({
      color: colDark.clone().lerp(new THREE.Color(0xffffff), 0.25),
      roughness: 0.35,
      metalness: 0.78
    });
    var matAccent = new THREE.MeshStandardMaterial({
      color: colAccent,
      emissive: colAccent,
      emissiveIntensity: 1.65,
      roughness: 0.22,
      metalness: 0.4
    });
    var matGlass = new THREE.MeshStandardMaterial({
      color: colAccent,
      emissive: colAccent,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.45,
      roughness: 0.1
    });

    var isFloating = biome === "gas";
    var baseY = safeHeight(getHeightAt, 0, 0) + (isFloating ? 10.5 : 0);

    // 1. Estructura central según bioma + semilla
    var centerStyle = Math.floor(rng() * 3);
    if (biome === "ocean" || centerStyle === 0) {
      // Domo geodésico monumental sobre plataforma
      if (isFloating) {
        addMesh(root, new THREE.CylinderGeometry(8.2, 6.2, 2.0, 10), matTrim, 0, baseY - 0.5, 0);
        addMesh(root, new THREE.ConeGeometry(4.5, 5.5, 10), matAccent, 0, baseY - 4.2, 0, Math.PI, 0, 0);
      } else {
        addAnchoredCyl(root, THREE, matPrimary, 8.2, 9.6, 2.0, 0, 0, getHeightAt, 2.2, 10);
      }
      addMesh(root, new THREE.SphereGeometry(6.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), matGlass, 0, baseY + 1.4, 0);
      addMesh(root, new THREE.TorusGeometry(6.4, 0.22, 8, 28), matAccent, 0, baseY + 1.4, 0, Math.PI * 0.5, 0, 0);
      addMesh(root, new THREE.OctahedronGeometry(1.5, 0), matAccent, 0, baseY + 4.2, 0);
    } else if (biome === "volcanic" || biome === "desert" || centerStyle === 1) {
      // Templo escalonado / pirámide
      var tiers = 4;
      for (var t = 0; t < tiers; t++) {
        var tw = 11.0 - t * 2.2;
        var th = 1.8;
        if (isFloating) {
          addMesh(root, new THREE.BoxGeometry(tw, th, tw), matPrimary, 0, baseY + 0.8 + t * th, 0);
        } else {
          addAnchoredBox(root, THREE, matPrimary, tw, th, tw, 0, 0, getHeightAt, t === 0 ? 2.0 : 0, 0, t * th);
        }
      }
      if (isFloating) {
        addMesh(root, new THREE.ConeGeometry(5.5, 4.5, 4), matAccent, 0, baseY - 2.2, 0, Math.PI, Math.PI * 0.25, 0);
      }
      addMesh(root, new THREE.ConeGeometry(1.6, 3.8, 4), matAccent, 0, baseY + tiers * 1.8 + 1.6, 0, 0, Math.PI * 0.25, 0);
    } else {
      // Aguja cristalina / monolito central
      if (isFloating) {
        addMesh(root, new THREE.CylinderGeometry(5.5, 4.2, 2.2, 8), matTrim, 0, baseY - 0.5, 0);
        addMesh(root, new THREE.ConeGeometry(3.8, 4.8, 8), matAccent, 0, baseY - 3.8, 0, Math.PI, 0, 0);
      } else {
        addAnchoredCyl(root, THREE, matTrim, 5.5, 7.0, 2.2, 0, 0, getHeightAt, 2.0, 8);
      }
      addMesh(root, new THREE.CylinderGeometry(1.2, 2.8, 12.0, 6), matPrimary, 0, baseY + 7.0, 0);
      addMesh(root, new THREE.ConeGeometry(1.6, 4.0, 6), matAccent, 0, baseY + 14.5, 0);
    }

    // Anillo flotante opcional sobre el centro
    if (biome === "gas" || rng() > 0.35) {
      addMesh(root, new THREE.TorusGeometry(5.4, 0.2, 8, 30), matAccent, 0, baseY + 10.5, 0, 0.4 + rng() * 0.4, rng(), 0);
    }
    addPointLight(root, THREE, colAccent.getHex(), 3.2, 34, 0, baseY + 8.5, 0);

    // 2. Asentamientos satélite radiales + puentes
    var count = 4 + Math.floor(rng() * 3); // 4 a 6 satélites
    var radius = 14.5 + rng() * 4.5;
    var centerHub = new THREE.Vector3(0, baseY + 1.4, 0);

    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2 + rng() * 0.18;
      var sx = Math.cos(ang) * radius;
      var sz = Math.sin(ang) * radius;
      var sy = isFloating ? baseY + (rng() - 0.5) * 1.6 : safeHeight(getHeightAt, sx, sz);

      if (isFloating) {
        addMesh(root, new THREE.CylinderGeometry(3.2, 2.2, 1.4, 8), matTrim, sx, sy, sz);
        addMesh(root, new THREE.ConeGeometry(2.0, 3.2, 8), matAccent, sx, sy - 2.2, sz, Math.PI, 0, 0);
      } else {
        addAnchoredCyl(root, THREE, matPrimary, 3.0, 3.8, 2.2, sx, sz, getHeightAt, 2.2, 8);
      }

      if (i % 2 === 0) {
        // Obelisco luminoso
        var oh = 5.5 + rng() * 3.5;
        addMesh(root, new THREE.CylinderGeometry(0.45, 0.95, oh, 4), matTrim, sx, sy + 1.6 + oh * 0.5, sz, 0, Math.PI * 0.25, 0);
        addMesh(root, new THREE.OctahedronGeometry(0.65, 0), matAccent, sx, sy + 2.2 + oh, sz);
      } else {
        // Sub-domo
        addMesh(root, new THREE.SphereGeometry(2.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), matGlass, sx, sy + 1.4, sz);
        addMesh(root, new THREE.TorusGeometry(2.7, 0.14, 6, 20), matAccent, sx, sy + 1.4, sz, Math.PI * 0.5, 0, 0);
      }

      if (i % 2 === 0 || isFloating || biome === "ocean") {
        addBridgeSpan(root, THREE, matTrim, matAccent, centerHub, new THREE.Vector3(sx, sy + 1.2, sz), 1.8);
      }
    }

    // 3. Monolitos / balizas perimetrales asentados en el terreno
    var perimeterCount = 8;
    for (var p = 0; p < perimeterCount; p++) {
      var pang = (p / perimeterCount) * Math.PI * 2 + 0.3;
      var pr = radius + 6.5 + rng() * 3.0;
      var px = Math.cos(pang) * pr;
      var pz = Math.sin(pang) * pr;
      var py = isFloating ? baseY - 1.5 : safeHeight(getHeightAt, px, pz);
      var ph = 3.2 + rng() * 3.0;
      if (!isFloating) {
        addAnchoredBox(root, THREE, matPrimary, 1.3, ph, 1.3, px, pz, getHeightAt, 1.8, -pang);
        addMesh(root, new THREE.BoxGeometry(0.5, 0.5, 0.5), matAccent, px, py + ph + 0.4, pz);
      }
    }
  };
})();

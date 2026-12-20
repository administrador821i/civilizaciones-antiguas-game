(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  // ---------------------------------------------------------------------------
  // Shared Procedural PBR Texture & Geometry Helpers
  // ---------------------------------------------------------------------------

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function hash2D(x, y, seed) {
    var n = Math.sin(x * 127.1 + y * 311.7 + (seed || 0) * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function makePBRTexture(THREE, opts) {
    var size = opts.size || 256;
    var repeatX = opts.repeatX || 1;
    var repeatY = opts.repeatY || 1;
    var seed = opts.seed || 1;

    var colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    var cctx = colorCanvas.getContext("2d");

    var bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    var bctx = bumpCanvas.getContext("2d");

    cctx.fillStyle = opts.baseColor || "#808080";
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);

    var pattern = opts.pattern || "stone";
    var i, x, y, w, h, v, r;

    if (pattern === "obsidian") {
      for (i = 0; i < 180; i++) {
        x = hash2D(i, 1, seed) * size;
        y = hash2D(i, 2, seed) * size;
        w = 8 + hash2D(i, 3, seed) * 36;
        h = 4 + hash2D(i, 4, seed) * 18;
        v = Math.floor(14 + hash2D(i, 5, seed) * 24);
        cctx.fillStyle = "rgb(" + v + "," + Math.floor(v * 0.85) + "," + Math.floor(v * 1.25) + ")";
        cctx.fillRect(x, y, w, h);
        var bv = Math.floor(80 + hash2D(i, 6, seed) * 130);
        bctx.fillStyle = "rgb(" + bv + "," + bv + "," + bv + ")";
        bctx.fillRect(x, y, w, h);
      }
      cctx.strokeStyle = opts.veinColor || "rgba(217, 4, 41, 0.35)";
      cctx.lineWidth = 1.5;
      bctx.strokeStyle = "#303030";
      bctx.lineWidth = 2;
      for (i = 0; i < 14; i++) {
        cctx.beginPath();
        bctx.beginPath();
        x = hash2D(i, 10, seed) * size;
        y = hash2D(i, 11, seed) * size;
        cctx.moveTo(x, y);
        bctx.moveTo(x, y);
        for (var s = 0; s < 4; s++) {
          x += (hash2D(i * 5 + s, 12, seed) - 0.5) * 60;
          y += (hash2D(i * 5 + s, 13, seed) - 0.5) * 60;
          cctx.lineTo(x, y);
          bctx.lineTo(x, y);
        }
        cctx.stroke();
        bctx.stroke();
      }
    } else if (pattern === "coral") {
      for (i = 0; i < 240; i++) {
        x = hash2D(i, 1, seed) * size;
        y = hash2D(i, 2, seed) * size;
        r = 2 + hash2D(i, 3, seed) * 9;
        var g = Math.floor(130 + hash2D(i, 4, seed) * 95);
        var b = Math.floor(140 + hash2D(i, 5, seed) * 90);
        cctx.fillStyle = "rgba(15," + g + "," + b + ",0.55)";
        cctx.beginPath();
        cctx.arc(x, y, r, 0, Math.PI * 2);
        cctx.fill();

        var br = Math.floor(60 + hash2D(i, 6, seed) * 170);
        bctx.fillStyle = "rgb(" + br + "," + br + "," + br + ")";
        bctx.beginPath();
        bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
        bctx.fill();
      }
    } else if (pattern === "hex") {
      var step = 32;
      cctx.strokeStyle = opts.accentColor || "rgba(125, 211, 252, 0.35)";
      cctx.lineWidth = 2;
      bctx.strokeStyle = "#404040";
      bctx.lineWidth = 3;
      for (var row = 0; row <= size / step + 1; row++) {
        for (var col = 0; col <= size / step + 1; col++) {
          var cx = col * step + (row % 2 ? step * 0.5 : 0);
          var cy = row * step * 0.86;
          cctx.beginPath();
          bctx.beginPath();
          for (var k = 0; k < 6; k++) {
            var ang = (Math.PI / 3) * k;
            var px = cx + Math.cos(ang) * (step * 0.52);
            var py = cy + Math.sin(ang) * (step * 0.52);
            if (k === 0) {
              cctx.moveTo(px, py);
              bctx.moveTo(px, py);
            } else {
              cctx.lineTo(px, py);
              bctx.lineTo(px, py);
            }
          }
          cctx.closePath();
          bctx.closePath();
          cctx.stroke();
          bctx.stroke();
        }
      }
    } else if (pattern === "panel") {
      var grid = 64;
      for (var gx = 0; gx < size; gx += grid) {
        for (var gy = 0; gy < size; gy += grid) {
          v = Math.floor(170 + hash2D(gx, gy, seed) * 45);
          cctx.fillStyle = "rgb(" + v + "," + (v + 5) + "," + (v + 12) + ")";
          cctx.fillRect(gx + 2, gy + 2, grid - 4, grid - 4);
          bctx.fillStyle = "#c8c8c8";
          bctx.fillRect(gx + 2, gy + 2, grid - 4, grid - 4);
        }
      }
    } else {
      // Sedimentary / amber / tidal stone blocks
      var rowH = 32;
      for (y = 0; y < size; y += rowH) {
        var offset = ((y / rowH) % 2) * 32;
        for (x = -32; x < size; x += 64) {
          var shade = (hash2D(x + offset, y, seed) - 0.5) * 34;
          cctx.fillStyle = opts.blockColor || "rgba(255,255,255,0.08)";
          cctx.fillRect(x + offset + 2, y + 2, 60, rowH - 4);
          var bShade = Math.floor(145 + shade);
          bctx.fillStyle = "rgb(" + bShade + "," + bShade + "," + bShade + ")";
          bctx.fillRect(x + offset + 2, y + 2, 60, rowH - 4);
        }
      }
      for (i = 0; i < 300; i++) {
        x = hash2D(i, 20, seed) * size;
        y = hash2D(i, 21, seed) * size;
        var g2 = Math.floor(90 + hash2D(i, 22, seed) * 110);
        bctx.fillStyle = "rgba(" + g2 + "," + g2 + "," + g2 + ",0.35)";
        bctx.fillRect(x, y, 3, 3);
      }
    }

    var map = new THREE.CanvasTexture(colorCanvas);
    if ("colorSpace" in map && THREE.SRGBColorSpace) {
      map.colorSpace = THREE.SRGBColorSpace;
    }
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);

    var bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(repeatX, repeatY);

    return { map: map, bumpMap: bumpMap };
  }

  function makeMat(THREE, texPair, opts) {
    var cfg = {
      color: opts.color !== undefined ? opts.color : 0xffffff,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.65,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.15
    };
    if (texPair) {
      if (texPair.map) cfg.map = texPair.map;
      if (texPair.bumpMap) {
        cfg.bumpMap = texPair.bumpMap;
        cfg.bumpScale = opts.bumpScale !== undefined ? opts.bumpScale : 0.15;
      }
    }
    if (opts.emissive !== undefined) {
      cfg.emissive = opts.emissive;
      cfg.emissiveIntensity = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 1.0;
    }
    if (opts.transparent) {
      cfg.transparent = true;
      cfg.opacity = opts.opacity !== undefined ? opts.opacity : 0.6;
    }
    if (opts.side !== undefined) cfg.side = opts.side;
    return new THREE.MeshStandardMaterial(cfg);
  }

  function addGrounded(root, obj, x, z, hAt, yOffset) {
    var y = hAt(x, z) + (yOffset || 0);
    obj.position.set(x, y, z);
    root.add(obj);
    return obj;
  }

  function buildBrazier(THREE, bodyMat, flameMat, scale) {
    var s = scale || 1;
    var g = new THREE.Group();
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * s, 0.7 * s, 1.1 * s, 6), bodyMat);
    base.position.y = 0.55 * s;
    g.add(base);

    var bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85 * s, 0.45 * s, 0.45 * s, 6), bodyMat);
    bowl.position.y = 1.25 * s;
    g.add(bowl);

    var flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.45 * s, 0), flameMat);
    flame.position.y = 1.75 * s;
    flame.scale.set(0.85, 1.4, 0.85);
    g.add(flame);
    g.userData.flame = flame;
    return g;
  }

  function buildArch(THREE, width, height, thickness, mat, trimMat) {
    var g = new THREE.Group();
    var halfW = width * 0.5;
    var colH = height * 0.68;

    var leftCol = new THREE.Mesh(new THREE.BoxGeometry(thickness, colH, thickness), mat);
    leftCol.position.set(-halfW, colH * 0.5 - 0.4, 0);
    g.add(leftCol);

    var rightCol = new THREE.Mesh(new THREE.BoxGeometry(thickness, colH, thickness), mat);
    rightCol.position.set(halfW, colH * 0.5 - 0.4, 0);
    g.add(rightCol);

    var archRadius = halfW;
    var segs = 9;
    for (var i = 0; i <= segs; i++) {
      var t = (i / segs) * Math.PI;
      var ax = Math.cos(t) * archRadius;
      var ay = colH - 0.4 + Math.sin(t) * (height - colH);
      var block = new THREE.Mesh(
        new THREE.BoxGeometry(thickness * 1.1, thickness * 0.9, thickness * 1.15),
        i === Math.floor(segs / 2) && trimMat ? trimMat : mat
      );
      block.position.set(ax, ay, 0);
      block.rotation.z = t - Math.PI * 0.5;
      g.add(block);
    }
    return g;
  }

  function registerAnimator(root, fn) {
    var prev = root.userData.update;
    root.userData.update = function (dt, elapsed) {
      if (typeof prev === "function") prev(dt, elapsed);
      fn(dt, elapsed);
    };
  }

  // ---------------------------------------------------------------------------
  // 1. Proxima Centauri b — Ciudadela del Anillo del Crepúsculo
  // ---------------------------------------------------------------------------
  window.PlanetCivilizations["proxima-centauri-b"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return safeHeight(getHeightAt, x, z); };

    var obsTex = makePBRTexture(THREE, {
      baseColor: "#120d17",
      veinColor: "rgba(225, 29, 72, 0.42)",
      pattern: "obsidian",
      repeatX: 2,
      repeatY: 2,
      seed: 11
    });
    var obsidianMat = makeMat(THREE, obsTex, {
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.48,
      bumpScale: 0.2
    });
    var plasmaMat = makeMat(THREE, null, {
      color: 0xff2a4b,
      emissive: 0xd90429,
      emissiveIntensity: 1.7,
      roughness: 0.2,
      metalness: 0.1
    });
    var crimsonCapMat = makeMat(THREE, null, {
      color: 0xc9184a,
      emissive: 0x9d0208,
      emissiveIntensity: 1.05,
      roughness: 0.45
    });
    var violetCapMat = makeMat(THREE, null, {
      color: 0x7b2cbf,
      emissive: 0x5a189a,
      emissiveIntensity: 1.15,
      roughness: 0.42
    });
    var stemMat = makeMat(THREE, null, {
      color: 0x24162b,
      emissive: 0x3c096c,
      emissiveIntensity: 0.35,
      roughness: 0.65
    });

    // Crescent Citadel oriented toward the immobile red dwarf (+Z)
    var centerY = hAt(0, 0);
    var citadel = new THREE.Group();
    citadel.position.set(0, centerY, 0);

    // Crescent stepped plinth (3 tiers)
    for (var tier = 0; tier < 3; tier++) {
      var rOuter = 11.5 - tier * 2.4;
      var tierH = 1.1;
      var arcMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(rOuter, rOuter + 0.5, tierH, 24, 1, false, -Math.PI * 0.65, Math.PI * 1.3),
        obsidianMat
      );
      arcMesh.position.y = tier * 1.05 + tierH * 0.5 - 0.5;
      citadel.add(arcMesh);
    }

    // Crescent Sanctuary Pillars & Curved Wall facing +Z
    var pillarCount = 9;
    for (var p = 0; p < pillarCount; p++) {
      var ang = -Math.PI * 0.6 + (p / (pillarCount - 1)) * Math.PI * 1.2;
      var rad = 9.2;
      var px = Math.sin(ang) * rad;
      var pz = Math.cos(ang) * rad;
      var pH = 7.5 + (1 - Math.abs(p - 4) / 4) * 6.5;

      var spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.05, pH, 5), obsidianMat);
      spire.position.set(px, pH * 0.5 + 1.2, pz);
      citadel.add(spire);

      var band = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.35, 5), plasmaMat);
      band.position.set(px, pH * 0.65 + 1.2, pz);
      citadel.add(band);
    }

    // Central Red-Dwarf Altar & Floating Plasma Core
    var altarPedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.0, 2.2, 6), obsidianMat);
    altarPedestal.position.set(0, 2.5, 2.5);
    citadel.add(altarPedestal);

    var plasmaCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.35, 1), plasmaMat);
    plasmaCore.position.set(0, 5.4, 2.5);
    citadel.add(plasmaCore);

    var coreRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.14, 8, 32), obsidianMat);
    coreRing.position.set(0, 5.4, 2.5);
    coreRing.rotation.x = Math.PI * 0.35;
    citadel.add(coreRing);

    root.add(citadel);

    // Outer Crescent Temples (2 flanking twilight shrines)
    var shrineAngles = [-Math.PI * 0.42, Math.PI * 0.42];
    for (var sIdx = 0; sIdx < shrineAngles.length; sIdx++) {
      var sa = shrineAngles[sIdx];
      var sx = Math.sin(sa) * 18;
      var sz = Math.cos(sa) * 18;
      var shrine = new THREE.Group();
      var baseSlab = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 1.4, 6), obsidianMat);
      baseSlab.position.y = 0.2;
      shrine.add(baseSlab);

      var arch = buildArch(THREE, 4.6, 5.8, 0.85, obsidianMat, plasmaMat);
      arch.position.y = 0.8;
      arch.rotation.y = sa;
      shrine.add(arch);

      addGrounded(root, shrine, sx, sz, hAt, 0);
    }

    // Red Plasma Braziers
    var braziers = [];
    var brazierCoords = [
      [-5.5, 9.5], [5.5, 9.5], [-10.5, 4.0], [10.5, 4.0],
      [-4.0, 15.0], [4.0, 15.0], [-14.0, -3.0], [14.0, -3.0]
    ];
    for (var b = 0; b < brazierCoords.length; b++) {
      var bc = brazierCoords[b];
      var brazier = buildBrazier(THREE, obsidianMat, plasmaMat, 0.95);
      addGrounded(root, brazier, bc[0], bc[1], hAt, -0.15);
      braziers.push(brazier);
    }

    // Giant Infrared-Absorbing Bioluminescent Flora (mushrooms & twisted trees)
    for (var f = 0; f < 14; f++) {
      var fa = (f / 14) * Math.PI * 2 + 0.25;
      var fr = 14.5 + (f % 3) * 4.2;
      var fx = Math.cos(fa) * fr;
      var fz = Math.sin(fa) * fr;
      var flora = new THREE.Group();
      var fScale = 0.85 + (f % 4) * 0.32;
      var stemH = 3.2 * fScale;

      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * fScale, 0.55 * fScale, stemH, 7), stemMat);
      stem.position.y = stemH * 0.5 - 0.3;
      stem.rotation.z = ((f % 2 === 0 ? 1 : -1) * 0.08);
      flora.add(stem);

      var capMat = f % 2 === 0 ? crimsonCapMat : violetCapMat;
      var cap = new THREE.Mesh(
        new THREE.SphereGeometry(2.1 * fScale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        capMat
      );
      cap.position.y = stemH - 0.5;
      flora.add(cap);

      var underGlow = new THREE.Mesh(new THREE.CylinderGeometry(1.4 * fScale, 0.3 * fScale, 0.35 * fScale, 10), plasmaMat);
      underGlow.position.y = stemH - 0.55;
      flora.add(underGlow);

      addGrounded(root, flora, fx, fz, hAt, 0);
    }

    // Red dwarf atmospheric point lights
    var l1 = new THREE.PointLight(0xff2a4b, 3.2, 42, 1.4);
    l1.position.set(0, centerY + 7.5, 4);
    root.add(l1);

    var l2 = new THREE.PointLight(0x9d4edd, 2.0, 36, 1.5);
    l2.position.set(-10, centerY + 5.0, -8);
    root.add(l2);

    registerAnimator(root, function (dt, elapsed) {
      plasmaCore.rotation.y += dt * 0.75;
      plasmaCore.position.y = 5.4 + Math.sin(elapsed * 1.8) * 0.25;
      coreRing.rotation.z += dt * 0.5;
      for (var i = 0; i < braziers.length; i++) {
        var fl = braziers[i].userData.flame;
        if (fl) fl.scale.y = 1.3 + Math.sin(elapsed * 4.5 + i) * 0.22;
      }
    });
  };

  // ---------------------------------------------------------------------------
  // 2. TRAPPIST-1 e — Templo Astronómico de los Siete Mundos
  // ---------------------------------------------------------------------------
  window.PlanetCivilizations["trappist-1-e"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return safeHeight(getHeightAt, x, z); };

    var stoneTex = makePBRTexture(THREE, {
      baseColor: "#4a5568",
      blockColor: "rgba(160, 174, 192, 0.14)",
      pattern: "stone",
      repeatX: 3,
      repeatY: 3,
      seed: 22
    });
    var tidalStoneMat = makeMat(THREE, stoneTex, {
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.12,
      bumpScale: 0.18
    });
    var goldMat = makeMat(THREE, null, {
      color: 0xf6ad55,
      emissive: 0x9c4221,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.88
    });
    var sunOrbMat = makeMat(THREE, null, {
      color: 0xff6b35,
      emissive: 0xff4500,
      emissiveIntensity: 1.5,
      roughness: 0.2
    });
    var poolMat = makeMat(THREE, null, {
      color: 0x1e4e8c,
      emissive: 0x0c2d57,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.78
    });

    var centerY = hAt(0, 0);

    // Stepped Amphitheater (Anfiteatro Escalonado)
    var amphi = new THREE.Group();
    amphi.position.set(0, centerY, 0);
    for (var step = 0; step < 4; step++) {
      var r = 13.5 - step * 2.1;
      var stepMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r + 0.4, 0.75, 28, 1, false, Math.PI * 0.2, Math.PI * 1.6),
        tidalStoneMat
      );
      stepMesh.position.y = (3 - step) * 0.7 - 0.2;
      amphi.add(stepMesh);
    }

    // Tidal Water Basin at the center
    var basin = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.25, 28), poolMat);
    basin.position.y = 0.05;
    amphi.add(basin);

    // Golden Solar / Gravitational Clock (Reloj Solar/Gravitacional Dorado)
    var clockBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 1.4, 12), tidalStoneMat);
    clockBase.position.y = 0.7;
    amphi.add(clockBase);

    var dialPlate = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.16, 24), goldMat);
    dialPlate.position.y = 1.45;
    amphi.add(dialPlate);

    var astrolabe = new THREE.Group();
    astrolabe.position.y = 4.2;

    var ringA = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 10, 36), goldMat);
    ringA.rotation.x = Math.PI * 0.25;
    astrolabe.add(ringA);

    var ringB = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.1, 10, 32), goldMat);
    ringB.rotation.y = Math.PI * 0.33;
    astrolabe.add(ringB);

    var ringC = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 8, 28), goldMat);
    ringC.rotation.z = Math.PI * 0.4;
    astrolabe.add(ringC);

    var trappistStar = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 16), sunOrbMat);
    astrolabe.add(trappistStar);

    // Gnomon pointer
    var gnomon = new THREE.Mesh(new THREE.ConeGeometry(0.18, 3.6, 6), goldMat);
    gnomon.position.set(0, 1.5, 0.9);
    gnomon.rotation.x = Math.PI * 0.22;
    astrolabe.add(gnomon);

    amphi.add(astrolabe);
    root.add(amphi);

    // 6 Orbital Pillars representing the 6 sibling worlds (b, c, d, f, g, h)
    var siblingColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xa8dadc];
    var siblingHeights = [7.5, 9.2, 8.0, 11.0, 10.2, 8.6];
    for (var w = 0; w < 6; w++) {
      var wa = -Math.PI * 0.65 + (w / 5) * Math.PI * 1.3;
      var wr = 18.5 + (w % 2) * 3.0;
      var wx = Math.sin(wa) * wr;
      var wz = Math.cos(wa) * wr;
      var pH = siblingHeights[w];

      var pillarGroup = new THREE.Group();
      var col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.05, pH, 8), tidalStoneMat);
      col.position.y = pH * 0.5 - 0.4;
      pillarGroup.add(col);

      var cap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.8, 0.5, 8), goldMat);
      cap.position.y = pH - 0.25;
      pillarGroup.add(cap);

      var worldMat = makeMat(THREE, null, {
        color: siblingColors[w],
        emissive: siblingColors[w],
        emissiveIntensity: 0.75,
        roughness: 0.35
      });
      var worldOrb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 14), worldMat);
      worldOrb.position.y = pH + 1.0;
      pillarGroup.add(worldOrb);

      var orbitHalo = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 6, 24), goldMat);
      orbitHalo.position.y = pH + 1.0;
      orbitHalo.rotation.x = Math.PI * 0.38;
      pillarGroup.add(orbitHalo);

      addGrounded(root, pillarGroup, wx, wz, hAt, 0);
    }

    // 3 Monumental Tidal Stone Arches over water/rock
    var archAngles = [0, Math.PI * 0.66, -Math.PI * 0.66];
    for (var a = 0; a < archAngles.length; a++) {
      var aa = archAngles[a];
      var ax = Math.sin(aa) * 15.5;
      var az = Math.cos(aa) * 15.5;
      var archWrap = new THREE.Group();

      var subPool = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.2, 20), poolMat);
      subPool.position.y = 0.05;
      archWrap.add(subPool);

      var stoneArch = buildArch(THREE, 6.2, 7.6, 1.15, tidalStoneMat, goldMat);
      stoneArch.rotation.y = aa;
      archWrap.add(stoneArch);

      addGrounded(root, archWrap, ax, az, hAt, 0);
    }

    var clockLight = new THREE.PointLight(0xffb703, 2.8, 40, 1.4);
    clockLight.position.set(0, centerY + 6, 0);
    root.add(clockLight);

    registerAnimator(root, function (dt) {
      ringA.rotation.z += dt * 0.35;
      ringB.rotation.x += dt * 0.45;
      ringC.rotation.y += dt * 0.6;
    });
  };

  // ---------------------------------------------------------------------------
  // 3. K2-18 b — Arcología Flotante Hicéana
  // ---------------------------------------------------------------------------
  window.PlanetCivilizations["k2-18-b"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return safeHeight(getHeightAt, x, z); };
    var baseY = hAt(0, 0) + 1.5;

    var coralTex = makePBRTexture(THREE, {
      baseColor: "#0f766e",
      pattern: "coral",
      repeatX: 3,
      repeatY: 3,
      seed: 33
    });
    var coralMat = makeMat(THREE, coralTex, {
      color: 0x2dd4bf,
      emissive: 0x0d9488,
      emissiveIntensity: 0.55,
      roughness: 0.52,
      metalness: 0.12,
      bumpScale: 0.22
    });
    var aquaGlowMat = makeMat(THREE, null, {
      color: 0x5eead4,
      emissive: 0x00f5d4,
      emissiveIntensity: 1.6,
      roughness: 0.15
    });
    var crystalDomeMat = makeMat(THREE, null, {
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.46
    });

    var arcology = new THREE.Group();
    arcology.position.set(0, baseY, 0);

    // Central Floating Coral Deck & Deep Keel
    var mainDeck = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 7.2, 1.4, 12), coralMat);
    mainDeck.position.y = -0.3;
    arcology.add(mainDeck);

    var deckRim = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.22, 8, 36), aquaGlowMat);
    deckRim.rotation.x = Math.PI * 0.5;
    deckRim.position.y = 0.4;
    arcology.add(deckRim);

    var centralKeel = new THREE.Mesh(new THREE.ConeGeometry(4.5, 9.0, 8), coralMat);
    centralKeel.rotation.x = Math.PI;
    centralKeel.position.y = -5.4;
    arcology.add(centralKeel);

    // Central Crystal Dome + Inner Bioluminescent Coral Spire
    var mainDome = new THREE.Mesh(
      new THREE.SphereGeometry(6.8, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      crystalDomeMat
    );
    mainDome.position.y = 0.4;
    arcology.add(mainDome);

    var innerSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.8, 5.6, 8), coralMat);
    innerSpire.position.y = 3.2;
    arcology.add(innerSpire);

    var innerBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 1), aquaGlowMat);
    innerBeacon.position.y = 6.2;
    arcology.add(innerBeacon);

    // 6 Radial Piers & Satellite Crystal Pods
    for (var i = 0; i < 6; i++) {
      var ang = (i / 6) * Math.PI * 2;
      var dx = Math.cos(ang);
      var dz = Math.sin(ang);

      var pier = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.65, 2.2), coralMat);
      pier.position.set(dx * 13.0, 0.0, dz * 13.0);
      pier.rotation.y = -ang;
      arcology.add(pier);

      var pierStrip = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.12, 0.3), aquaGlowMat);
      pierStrip.position.set(dx * 13.0, 0.36, dz * 13.0);
      pierStrip.rotation.y = -ang;
      arcology.add(pierStrip);

      var podDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 2.6, 1.2, 8), coralMat);
      podDeck.position.set(dx * 18.5, -0.1, dz * 18.5);
      arcology.add(podDeck);

      var podDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.7, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        crystalDomeMat
      );
      podDome.position.set(dx * 18.5, 0.5, dz * 18.5);
      arcology.add(podDome);
    }

    // 5 Emerging Underwater Coral Towers
    for (var t = 0; t < 5; t++) {
      var ta = (t / 5) * Math.PI * 2 + 0.52;
      var tr = 12.0 + (t % 2) * 3.5;
      var tx = Math.cos(ta) * tr;
      var tz = Math.sin(ta) * tr;
      var aboveH = 7.0 + (t % 3) * 2.5;
      var totalH = aboveH + 10.0;

      var tower = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.8, totalH, 7), coralMat);
      tower.position.set(tx, aboveH * 0.5 - 5.0, tz);
      arcology.add(tower);

      var collar = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.14, 8, 20), aquaGlowMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(tx, aboveH * 0.65, tz);
      arcology.add(collar);
    }

    // 12 Luminous Buoys in Outer Ocean Ring
    var buoys = [];
    for (var b = 0; b < 12; b++) {
      var ba = (b / 12) * Math.PI * 2;
      var br = 24.5 + (b % 2) * 2.5;
      var buoy = new THREE.Group();
      buoy.position.set(Math.cos(ba) * br, 0, Math.sin(ba) * br);

      var floatBody = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.4, 1.0, 8), coralMat);
      buoy.add(floatBody);

      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 1.6, 6), coralMat);
      mast.position.y = 1.2;
      buoy.add(mast);

      var orb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), aquaGlowMat);
      orb.position.y = 2.15;
      buoy.add(orb);

      arcology.add(buoy);
      buoys.push(buoy);
    }

    root.add(arcology);

    var oceanLight = new THREE.PointLight(0x2dd4bf, 3.2, 46, 1.4);
    oceanLight.position.set(0, baseY + 5.5, 0);
    root.add(oceanLight);

    registerAnimator(root, function (dt, elapsed) {
      arcology.position.y = baseY + Math.sin(elapsed * 0.9) * 0.18;
      innerBeacon.rotation.y += dt * 0.8;
      for (var i = 0; i < buoys.length; i++) {
        buoys[i].position.y = Math.sin(elapsed * 1.6 + i * 0.7) * 0.25;
      }
    });
  };

  // ---------------------------------------------------------------------------
  // 4. Kepler-442 b — Ciudad Aterrazada del Atardecer Dorado
  // ---------------------------------------------------------------------------
  window.PlanetCivilizations["kepler-442-b"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return safeHeight(getHeightAt, x, z); };

    var amberTex = makePBRTexture(THREE, {
      baseColor: "#b45309",
      blockColor: "rgba(251, 191, 36, 0.16)",
      pattern: "stone",
      repeatX: 3,
      repeatY: 2,
      seed: 44
    });
    var amberStoneMat = makeMat(THREE, amberTex, {
      color: 0xf59e0b,
      roughness: 0.72,
      metalness: 0.14,
      bumpScale: 0.18
    });
    var goldTrimMat = makeMat(THREE, null, {
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.3,
      roughness: 0.25,
      metalness: 0.86
    });
    var monolithMat = makeMat(THREE, null, {
      color: 0xff6b00,
      emissive: 0xe85d04,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.55
    });
    var sailMat = makeMat(THREE, null, {
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.72,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide
    });
    var trunkMat = makeMat(THREE, null, {
      color: 0x78350f,
      roughness: 0.85
    });
    var foliageMat = makeMat(THREE, null, {
      color: 0x10b981,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.65
    });

    var centerY = hAt(0, 0);

    // 4 Concentric Amber & Gold Stone Terraces
    var terraces = new THREE.Group();
    terraces.position.set(0, centerY, 0);
    for (var t = 0; t < 4; t++) {
      var r = 16.5 - t * 3.2;
      var h = 1.4;
      var y = t * 1.35;
      var deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.8, h, 8), amberStoneMat);
      deck.position.y = y + h * 0.5 - 0.5;
      terraces.add(deck);

      var goldRim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 6, 8), goldTrimMat);
      goldRim.rotation.x = Math.PI * 0.5;
      goldRim.rotation.z = Math.PI / 8;
      goldRim.position.y = y + h - 0.5;
      terraces.add(goldRim);
    }

    // Central Great Orange Monolith (Gran Monolito Naranja)
    var monolith = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 16.5, 4), monolithMat);
    monolith.position.y = 4.9 + 8.25;
    monolith.rotation.y = Math.PI * 0.25;
    terraces.add(monolith);

    var monolithCrown = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldTrimMat);
    monolithCrown.position.y = 4.9 + 17.5;
    terraces.add(monolithCrown);

    root.add(terraces);

    // 6 Ornamental Solar Sails around the terraces
    var sails = [];
    for (var s = 0; s < 6; s++) {
      var sa = (s / 6) * Math.PI * 2;
      var sr = 12.5;
      var sx = Math.cos(sa) * sr;
      var sz = Math.sin(sa) * sr;

      var sailGroup = new THREE.Group();
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 9.5, 6), goldTrimMat);
      mast.position.y = 4.5;
      sailGroup.add(mast);

      var wing = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.2), sailMat);
      wing.position.set(0, 5.8, 0.2);
      wing.rotation.y = 0.25;
      sailGroup.add(wing);

      sailGroup.rotation.y = -sa + Math.PI * 0.5;
      addGrounded(root, sailGroup, sx, sz, hAt, 0.6);
      sails.push(wing);
    }

    // 10 Golden-Emerald Trees in Plazas
    for (var f = 0; f < 10; f++) {
      var fa = (f / 10) * Math.PI * 2 + 0.31;
      var fr = 18.5 + (f % 2) * 3.5;
      var fx = Math.cos(fa) * fr;
      var fz = Math.sin(fa) * fr;

      var tree = new THREE.Group();
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 3.2, 6), trunkMat);
      trunk.position.y = 1.4;
      tree.add(trunk);

      var canopyA = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65, 1), foliageMat);
      canopyA.position.y = 3.4;
      tree.add(canopyA);

      var canopyB = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), foliageMat);
      canopyB.position.set(0.65, 4.1, 0.4);
      tree.add(canopyB);

      addGrounded(root, tree, fx, fz, hAt, -0.2);
    }

    var sunsetLight = new THREE.PointLight(0xff8c00, 3.0, 44, 1.4);
    sunsetLight.position.set(0, centerY + 14, 0);
    root.add(sunsetLight);

    // --- Metrópoli Futurista, Rascacielos Cromo-Cian, Puerto Espacial y Nave Nodriza (Ref. Imagen 2) ---
    var chromeMat = makeMat(THREE, null, { color: 0x334155, metalness: 0.88, roughness: 0.22 });
    var cyanNeonMat = makeMat(THREE, null, { color: 0x38bdf8, emissive: 0x00e5ff, emissiveIntensity: 2.2, roughness: 0.1 });
    var redNeonMat = makeMat(THREE, null, { color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 2.0, roughness: 0.15 });
    var cityOrangeMat = makeMat(THREE, null, { color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 1.1, roughness: 0.35 });

    // 6 Rascacielos oscuros acanalados con tiras verticales cian
    var towerCoords = [[-22, -26, 26], [-12, -32, 34], [12, -32, 32], [22, -26, 24], [-28, -14, 22], [28, -14, 23]];
    for (var tw = 0; tw < towerCoords.length; tw++) {
      var tc = towerCoords[tw];
      var twGrp = new THREE.Group();
      var twBody = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.8, tc[2], 8), chromeMat);
      twBody.position.y = tc[2] * 0.5;
      twGrp.add(twBody);
      var twStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, tc[2] * 0.88, 0.42), cyanNeonMat);
      twStripe.position.set(0, tc[2] * 0.48, 2.1);
      twGrp.add(twStripe);
      var twCap = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.5, 8), cyanNeonMat);
      twCap.position.y = tc[2] + 0.25;
      twGrp.add(twCap);
      addGrounded(root, twGrp, tc[0], tc[1], hAt, -0.5);
    }

    // Bloques urbanos iluminados en naranja formando avenidas
    var blockCoords = [[-20, 12], [20, 12], [-24, 24], [24, 24], [-14, 28], [14, 28]];
    for (var bk = 0; bk < blockCoords.length; bk++) {
      var bc = blockCoords[bk];
      var bMesh = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.8, 5.2), chromeMat);
      bMesh.position.y = 1.4;
      var bTrim = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.28, 5.4), cityOrangeMat);
      bTrim.position.y = 2.6;
      var bGrp = new THREE.Group();
      bGrp.add(bMesh); bGrp.add(bTrim);
      addGrounded(root, bGrp, bc[0], bc[1], hAt, -0.3);
    }

    // 3 Plataformas Circulares de Lanzamiento Cian con Cohetes Verticales
    var padCoords = [[-16, 19], [16, 19], [0, 29]];
    var plumes = [];
    for (var pd = 0; pd < padCoords.length; pd++) {
      var pc = padCoords[pd];
      var pGrp = new THREE.Group();
      var padRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.24, 8, 28), cyanNeonMat);
      padRing.rotation.x = Math.PI * 0.5; padRing.position.y = 0.4;
      pGrp.add(padRing);
      var padBase = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.9, 0.6, 20), chromeMat);
      padBase.position.y = 0.2;
      pGrp.add(padBase);
      var rocket = new THREE.Mesh(new THREE.ConeGeometry(0.95, 7.2, 12), chromeMat);
      rocket.position.y = 5.4;
      pGrp.add(rocket);
      var plume = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.35, 2.2, 12), cyanNeonMat);
      plume.position.y = 1.4;
      pGrp.add(plume);
      plumes.push(plume);
      addGrounded(root, pGrp, pc[0], pc[1], hAt, 0.0);
    }

    // Nave Nodriza Platillo Gigante Suspendida con Haz Tractor Vertical
    var mothership = new THREE.Group();
    mothership.position.set(0, centerY + 35, -6);
    var saucerUpper = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 13.5, 2.8, 32), chromeMat);
    saucerUpper.position.y = 1.4;
    mothership.add(saucerUpper);
    var saucerLower = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 4.8, 2.4, 32), chromeMat);
    saucerLower.position.y = -1.2;
    mothership.add(saucerLower);
    var saucerCyanRim = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.28, 8, 40), cyanNeonMat);
    saucerCyanRim.rotation.x = Math.PI * 0.5;
    mothership.add(saucerCyanRim);
    var saucerRedRim = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.22, 8, 32), redNeonMat);
    saucerRedRim.rotation.x = Math.PI * 0.5; saucerRedRim.position.y = -1.3;
    mothership.add(saucerRedRim);
    var tractorBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 3.6, 28, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    tractorBeam.position.y = -15.5;
    mothership.add(tractorBeam);
    root.add(mothership);

    registerAnimator(root, function (dt, elapsed) {
      monolithCrown.rotation.y += dt * 0.65;
      monolithCrown.position.y = 22.4 + Math.sin(elapsed * 1.4) * 0.3;
      mothership.rotation.y += dt * 0.14;
      mothership.position.y = centerY + 35 + Math.sin(elapsed * 0.9) * 0.9;
      var pScale = 0.88 + 0.16 * Math.sin(elapsed * 5.0);
      for (var i = 0; i < plumes.length; i++) {
        plumes[i].scale.set(1, pScale, 1);
      }
    });
  };

  // ---------------------------------------------------------------------------
  // 5. Kepler-47 c — Observatorio Binario de Dos Soles y Relámpagos Violetas
  // ---------------------------------------------------------------------------
  window.PlanetCivilizations["kepler-47-c"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return safeHeight(getHeightAt, x, z); };
    var baseY = hAt(0, 0) + 12;

    var deckTex = makePBRTexture(THREE, {
      baseColor: "#cbd5e1",
      pattern: "panel",
      repeatX: 4,
      repeatY: 4,
      seed: 55
    });
    var platformMat = makeMat(THREE, deckTex, {
      color: 0xe2e8f0,
      roughness: 0.34,
      metalness: 0.68,
      bumpScale: 0.12
    });
    var goldTowerMat = makeMat(THREE, null, {
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.5,
      roughness: 0.22,
      metalness: 0.88
    });
    var crimsonTowerMat = makeMat(THREE, null, {
      color: 0xf43f5e,
      emissive: 0x9f1239,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.82
    });
    var violetLightningMat = makeMat(THREE, null, {
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 1.85,
      roughness: 0.15
    });
    var domeGlassMat = makeMat(THREE, null, {
      color: 0xe0e7ff,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.2,
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.44
    });
    var cloudMat = makeMat(THREE, null, {
      color: 0xf1f5f9,
      emissive: 0x475569,
      emissiveIntensity: 0.2,
      roughness: 0.9,
      transparent: true,
      opacity: 0.55
    });

    var obs = new THREE.Group();
    obs.position.set(0, baseY, 0);

    // Floating Cloud-Deck Platform
    var mainDeck = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 11.0, 1.6, 8), platformMat);
    mainDeck.position.y = -0.8;
    obs.add(mainDeck);

    var underEngine = new THREE.Mesh(new THREE.ConeGeometry(5.5, 4.5, 8), platformMat);
    underEngine.rotation.x = Math.PI;
    underEngine.position.y = -3.8;
    obs.add(underEngine);

    // Surrounding Cloud Wisps
    for (var c = 0; c < 10; c++) {
      var ca = (c / 10) * Math.PI * 2;
      var cr = 13.5 + (c % 2) * 3.0;
      var cloud = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), cloudMat);
      cloud.scale.set(1.8, 0.38, 1.3);
      cloud.position.set(Math.cos(ca) * cr, -2.0 + (c % 3) * 0.4, Math.sin(ca) * cr);
      obs.add(cloud);
    }

    // Central Exomoon Observation Dome
    var rotunda = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 2.4, 16), platformMat);
    rotunda.position.y = 1.2;
    obs.add(rotunda);

    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      domeGlassMat
    );
    dome.position.y = 2.4;
    obs.add(dome);

    var telescope = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 5.8, 10), platformMat);
    telescope.position.set(0, 4.5, 1.4);
    telescope.rotation.x = Math.PI * 0.28;
    obs.add(telescope);

    // Two Mirror Towers: Golden (G-type star) & Crimson (M-type star)
    function buildMirrorTower(xPos, towerMat, faceSign) {
      var tg = new THREE.Group();
      tg.position.set(xPos, 0, 0);

      var base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.3, 2.0, 8), platformMat);
      base.position.y = 1.0;
      tg.add(base);

      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.45, 10.5, 8), towerMat);
      shaft.position.y = 7.25;
      tg.add(shaft);

      var dish = new THREE.Mesh(
        new THREE.SphereGeometry(2.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.38),
        towerMat
      );
      dish.position.set(0, 13.0, 0);
      dish.rotation.x = Math.PI * 0.65;
      dish.rotation.z = faceSign * 0.35;
      tg.add(dish);

      var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), towerMat);
      beacon.position.y = 14.2;
      tg.add(beacon);

      return tg;
    }

    obs.add(buildMirrorTower(-8.5, goldTowerMat, 1));
    obs.add(buildMirrorTower(8.5, crimsonTowerMat, -1));

    // 4 Violet Lightning-Rod Spirals (Espirales Pararrayos Violetas)
    var spiralCoords = [
      [-6.5, -8.5], [6.5, -8.5], [-6.5, 8.5], [6.5, 8.5]
    ];
    var lightningOrbs = [];
    for (var sp = 0; sp < spiralCoords.length; sp++) {
      var sc = spiralCoords[sp];
      var pylon = new THREE.Group();
      pylon.position.set(sc[0], 0, sc[1]);

      var coreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 9.0, 6), platformMat);
      coreRod.position.y = 4.5;
      pylon.add(coreRod);

      for (var k = 0; k < 10; k++) {
        var ka = k * 0.85;
        var coil = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.22), violetLightningMat);
        coil.position.set(Math.cos(ka) * 0.65, 1.0 + k * 0.78, Math.sin(ka) * 0.65);
        coil.rotation.y = -ka;
        pylon.add(coil);
      }

      var sparkOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), violetLightningMat);
      sparkOrb.position.y = 9.5;
      pylon.add(sparkOrb);
      lightningOrbs.push(sparkOrb);

      obs.add(pylon);
    }

    root.add(obs);

    var violetLight = new THREE.PointLight(0xa855f7, 3.0, 42, 1.4);
    violetLight.position.set(0, baseY + 10, 0);
    root.add(violetLight);

    registerAnimator(root, function (dt, elapsed) {
      obs.position.y = baseY + Math.sin(elapsed * 0.7) * 0.25;
      for (var i = 0; i < lightningOrbs.length; i++) {
        lightningOrbs[i].rotation.y += dt * 2.2;
        lightningOrbs[i].scale.setScalar(0.9 + Math.sin(elapsed * 6.0 + i * 1.5) * 0.18);
      }
    });
  };

  // ---------------------------------------------------------------------------
  // 6. Gliese 667 C c — Santuario Prismático de los Tres Soles
  // ---------------------------------------------------------------------------
  window.PlanetCivilizations["gliese-667-c-c"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return safeHeight(getHeightAt, x, z); };

    var hexTex = makePBRTexture(THREE, {
      baseColor: "#1e293b",
      accentColor: "rgba(125, 211, 252, 0.35)",
      pattern: "hex",
      repeatX: 4,
      repeatY: 4,
      seed: 66
    });
    var stoneMat = makeMat(THREE, hexTex, {
      color: 0xe2e8f0,
      roughness: 0.58,
      metalness: 0.24,
      bumpScale: 0.15
    });
    var altarGlowMat = makeMat(THREE, null, {
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.15
    });

    var prismDefs = [
      { color: 0x38bdf8, emissive: 0x0284c7 }, // Cyan-white sun
      { color: 0xfbbf24, emissive: 0xd97706 }, // Gold-amber sun
      { color: 0xfb7185, emissive: 0xe11d48 }  // Rose-crimson sun
    ];

    var centerY = hAt(0, 0);

    // Hexagonal Star Courtyard (Patio Estelar Hexagonal)
    var courtyard = new THREE.Group();
    courtyard.position.set(0, centerY, 0);

    var outerHex = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 17.5, 1.0, 6), stoneMat);
    outerHex.position.y = 0.0;
    courtyard.add(outerHex);

    var innerHex = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11.0, 0.6, 6), stoneMat);
    innerHex.position.y = 0.6;
    courtyard.add(innerHex);

    // Inlaid 6-pointed star beams
    for (var b = 0; b < 3; b++) {
      var beam = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.12, 0.45), altarGlowMat);
      beam.position.y = 0.92;
      beam.rotation.y = (b * Math.PI) / 3;
      courtyard.add(beam);
    }

    // 6 Hexagonal Perimeter Low Pillars
    for (var hp = 0; hp < 6; hp++) {
      var ha = (hp / 6) * Math.PI * 2;
      var hx = Math.cos(ha) * 15.0;
      var hz = Math.sin(ha) * 15.0;
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 2.6, 6), stoneMat);
      post.position.set(hx, 1.6, hz);
      courtyard.add(post);

      var capCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), altarGlowMat);
      capCrystal.position.set(hx, 3.25, hz);
      courtyard.add(capCrystal);
    }

    // Central Convergence Altar
    var centerPedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 1.8, 6), stoneMat);
    centerPedestal.position.y = 1.6;
    courtyard.add(centerPedestal);

    var triCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), altarGlowMat);
    triCrystal.position.y = 3.8;
    courtyard.add(triCrystal);

    root.add(courtyard);

    // 3 Triangular Prismatic Crystal Obelisks + Luminous Altars
    var obeliskCrystals = [];
    for (var p = 0; p < 3; p++) {
      var pa = (p / 3) * Math.PI * 2 - Math.PI * 0.5;
      var pr = 11.2;
      var px = Math.cos(pa) * pr;
      var pz = Math.sin(pa) * pr;

      var prismMat = makeMat(THREE, null, {
        color: prismDefs[p].color,
        emissive: prismDefs[p].emissive,
        emissiveIntensity: 0.75,
        roughness: 0.08,
        metalness: 0.22,
        transparent: true,
        opacity: 0.76
      });

      var obGroup = new THREE.Group();

      var plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 1.5, 3), stoneMat);
      plinth.position.y = 0.5;
      plinth.rotation.y = -pa;
      obGroup.add(plinth);

      var obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 2.1, 15.5, 3), prismMat);
      obelisk.position.y = 9.0;
      obelisk.rotation.y = -pa;
      obGroup.add(obelisk);
      obeliskCrystals.push(obelisk);

      // Refracted light beam toward the central convergence altar
      var rayLen = pr - 1.5;
      var ray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.35, rayLen, 6), prismMat);
      ray.position.set(-Math.cos(pa) * (rayLen * 0.5), 4.2, -Math.sin(pa) * (rayLen * 0.5));
      ray.rotation.z = Math.PI * 0.5;
      ray.rotation.y = -pa;
      obGroup.add(ray);

      // Satellite Luminous Altar at base of each obelisk
      var satAltar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 1.2, 6), stoneMat);
      satAltar.position.set(-Math.cos(pa) * 3.0, 0.8, -Math.sin(pa) * 3.0);
      obGroup.add(satAltar);

      var satOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), prismMat);
      satOrb.position.set(-Math.cos(pa) * 3.0, 1.9, -Math.sin(pa) * 3.0);
      obGroup.add(satOrb);

      addGrounded(root, obGroup, px, pz, hAt, 0.2);
    }

    var prismLight = new THREE.PointLight(0x7dd3fc, 3.0, 44, 1.4);
    prismLight.position.set(0, centerY + 6.5, 0);
    root.add(prismLight);

    registerAnimator(root, function (dt, elapsed) {
      triCrystal.rotation.y += dt * 0.9;
      triCrystal.position.y = 3.8 + Math.sin(elapsed * 1.7) * 0.25;
      for (var i = 0; i < obeliskCrystals.length; i++) {
        obeliskCrystals[i].material.emissiveIntensity = 0.68 + Math.sin(elapsed * 2.0 + i * 2.1) * 0.18;
      }
    });
  };
})();

(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  // ============================================================================
  // Shared Helpers: Safe Terrain Height, Deterministic PRNG & Procedural PBR
  // ============================================================================

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function createRng(seed) {
    var s = (seed >>> 0) || 1337;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeCanvas(size) {
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  function toCanvasTexture(THREE, canvas, repeatX, repeatY, isColor) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    if (isColor && "SRGBColorSpace" in THREE) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Generates paired procedural albedo (map) and bumpMap CanvasTextures.
   * Modes: "jupiter", "saturn", "uranus", "neptune".
   */
  function createPBRTextures(THREE, mode, repeatX, repeatY) {
    var size = 256;
    var colorCanvas = makeCanvas(size);
    var bumpCanvas = makeCanvas(size);
    var cctx = colorCanvas.getContext("2d");
    var bctx = bumpCanvas.getContext("2d");
    var rand = createRng(
      mode === "jupiter" ? 401 :
      mode === "saturn" ? 602 :
      mode === "uranus" ? 703 : 804
    );

    if (mode === "jupiter") {
      // Storm-forged bronze/titanium plating with riveted seams & amber conduits
      cctx.fillStyle = "#4d3324";
      cctx.fillRect(0, 0, size, size);
      bctx.fillStyle = "#808080";
      bctx.fillRect(0, 0, size, size);

      for (var y = 0; y < size; y += 32) {
        cctx.fillStyle = (y / 32) % 2 === 0 ? "#66402a" : "#3f291c";
        cctx.fillRect(0, y, size, 30);
        cctx.fillStyle = "#ff9933";
        cctx.fillRect(0, y + 30, size, 2);

        bctx.fillStyle = "#b0b0b0";
        bctx.fillRect(0, y + 2, size, 26);
        bctx.fillStyle = "#303030";
        bctx.fillRect(0, y + 29, size, 3);
      }

      for (var x = 0; x < size; x += 64) {
        cctx.fillStyle = "#2b1b12";
        cctx.fillRect(x, 0, 2, size);
        bctx.fillStyle = "#383838";
        bctx.fillRect(x, 0, 2, size);
        for (var ry = 8; ry < size; ry += 32) {
          cctx.fillStyle = "#d99b52";
          cctx.beginPath();
          cctx.arc(x + 8, ry, 2.2, 0, Math.PI * 2);
          cctx.fill();
          bctx.fillStyle = "#ffffff";
          bctx.beginPath();
          bctx.arc(x + 8, ry, 2.2, 0, Math.PI * 2);
          bctx.fill();
        }
      }
    } else if (mode === "saturn") {
      // Hexagonal golden-amber ice-marble with celestial brass lattice
      cctx.fillStyle = "#c99b49";
      cctx.fillRect(0, 0, size, size);
      bctx.fillStyle = "#7a7a7a";
      bctx.fillRect(0, 0, size, size);

      for (var i = 0; i < 45; i++) {
        var sx = rand() * size;
        var sy = rand() * size;
        var sw = 24 + rand() * 60;
        var sh = 4 + rand() * 14;
        cctx.fillStyle = rand() > 0.5 ? "rgba(255, 224, 145, 0.22)" : "rgba(130, 78, 22, 0.22)";
        cctx.fillRect(sx, sy, sw, sh);
        bctx.fillStyle = rand() > 0.5 ? "rgba(210, 210, 210, 0.25)" : "rgba(70, 70, 70, 0.25)";
        bctx.fillRect(sx, sy, sw, sh);
      }

      // Hexagonal engraved lattice
      var r = 24;
      var dx = r * 1.5;
      var dy = r * Math.sqrt(3);
      cctx.strokeStyle = "rgba(255, 215, 110, 0.55)";
      cctx.lineWidth = 2;
      bctx.strokeStyle = "#303030";
      bctx.lineWidth = 2.5;
      for (var row = -1; row < size / dy + 2; row++) {
        for (var col = -1; col < size / dx + 2; col++) {
          var cx = col * dx;
          var cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
          cctx.beginPath();
          bctx.beginPath();
          for (var k = 0; k < 6; k++) {
            var ang = (Math.PI / 3) * k;
            var px = cx + r * Math.cos(ang);
            var py = cy + r * Math.sin(ang);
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
    } else if (mode === "uranus") {
      // Faceted cyan diamond lattice with turquoise cryo-veins
      cctx.fillStyle = "#5ee6f0";
      cctx.fillRect(0, 0, size, size);
      bctx.fillStyle = "#888888";
      bctx.fillRect(0, 0, size, size);

      var cell = 32;
      for (var gy = 0; gy < size; gy += cell) {
        for (var gx = 0; gx < size; gx += cell) {
          var shade = Math.floor(140 + rand() * 100);
          cctx.fillStyle = "rgba(" + Math.floor(shade * 0.45) + "," + shade + ",255,0.45)";
          cctx.beginPath();
          cctx.moveTo(gx, gy);
          cctx.lineTo(gx + cell, gy);
          cctx.lineTo(gx + cell * 0.5, gy + cell);
          cctx.closePath();
          cctx.fill();

          var bVal = Math.floor(90 + rand() * 150);
          bctx.fillStyle = "rgb(" + bVal + "," + bVal + "," + bVal + ")";
          bctx.beginPath();
          bctx.moveTo(gx, gy);
          bctx.lineTo(gx + cell, gy);
          bctx.lineTo(gx + cell * 0.5, gy + cell);
          bctx.closePath();
          bctx.fill();
        }
      }

      cctx.strokeStyle = "rgba(210, 255, 255, 0.5)";
      cctx.lineWidth = 1.5;
      for (var d = -size; d < size * 2; d += 32) {
        cctx.beginPath();
        cctx.moveTo(d, 0);
        cctx.lineTo(d + size, size);
        cctx.stroke();
      }
    } else {
      // Neptune: deep sapphire aerodynamic cryo-basalt with wind striations & electric channels
      cctx.fillStyle = "#0b245c";
      cctx.fillRect(0, 0, size, size);
      bctx.fillStyle = "#707070";
      bctx.fillRect(0, 0, size, size);

      for (var w = 0; w < 64; w++) {
        var wy = rand() * size;
        var wh = 2 + rand() * 6;
        cctx.fillStyle = rand() > 0.35 ? "rgba(32, 110, 235, 0.35)" : "rgba(5, 16, 48, 0.45)";
        cctx.fillRect(0, wy, size, wh);
        bctx.fillStyle = rand() > 0.5 ? "rgba(200, 200, 200, 0.35)" : "rgba(40, 40, 40, 0.35)";
        bctx.fillRect(0, wy, size, wh);
      }

      for (var c = 24; c < size; c += 48) {
        cctx.fillStyle = "#1ec8ff";
        cctx.fillRect(0, c, size, 2);
        bctx.fillStyle = "#e0e0e0";
        bctx.fillRect(0, c, size, 3);
      }
    }

    return {
      map: toCanvasTexture(THREE, colorCanvas, repeatX, repeatY, true),
      bumpMap: toCanvasTexture(THREE, bumpCanvas, repeatX, repeatY, false)
    };
  }

  function attachUpdater(root, fn) {
    root.userData.update = fn;
    return fn;
  }

  // ============================================================================
  // 1. SOL-JUPITER — Ciudadela Cosechadora de Tormentas de la Gran Mancha Roja
  // ============================================================================

  window.PlanetCivilizations["sol-jupiter"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0) + 12;
    var tex = createPBRTextures(THREE, "jupiter", 3, 3);

    var hullMat = new THREE.MeshStandardMaterial({
      color: 0x8a5a3c,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.18,
      metalness: 0.72,
      roughness: 0.36
    });

    var darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x2b201c,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.12,
      metalness: 0.85,
      roughness: 0.28
    });

    var goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe6a145,
      metalness: 0.88,
      roughness: 0.22
    });

    var coreEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff6a00,
      emissiveIntensity: 2.2,
      metalness: 0.2,
      roughness: 0.25
    });

    var arcMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xffb732,
      emissiveIntensity: 2.6,
      transparent: true,
      opacity: 0.88
    });

    var citadel = new THREE.Group();
    citadel.position.set(0, baseY, 0);
    root.add(citadel);

    // Main suspended orbital-atmospheric platform
    var mainDeck = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 11.5, 2.2, 8), hullMat);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;
    citadel.add(mainDeck);

    var upperDeck = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 10.5, 1.4, 8), darkMetalMat);
    upperDeck.position.y = 1.8;
    upperDeck.castShadow = true;
    upperDeck.receiveShadow = true;
    citadel.add(upperDeck);

    // Sub-platform metallic-hydrogen storm siphon funnel
    var siphonOuter = new THREE.Mesh(new THREE.ConeGeometry(7.2, 9.5, 12, 1, true), darkMetalMat);
    siphonOuter.rotation.x = Math.PI;
    siphonOuter.position.y = -5.6;
    citadel.add(siphonOuter);

    var siphonCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.6, 10.5, 12), coreEmissiveMat);
    siphonCore.position.y = -5.8;
    citadel.add(siphonCore);

    // Central Harvester Reactor Spire
    var spireBase = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, 5.5, 8), hullMat);
    spireBase.position.y = 5.2;
    citadel.add(spireBase);

    var reactorOrb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 16), coreEmissiveMat);
    reactorOrb.position.y = 9.4;
    citadel.add(reactorOrb);

    var reactorRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.32, 10, 32), goldTrimMat);
    reactorRing.position.y = 9.4;
    reactorRing.rotation.x = Math.PI * 0.38;
    citadel.add(reactorRing);

    var upperNeedle = new THREE.Mesh(new THREE.ConeGeometry(1.3, 6.8, 8), goldTrimMat);
    upperNeedle.position.y = 14.5;
    citadel.add(upperNeedle);

    // Concentric aerial dock rings
    var innerRing = new THREE.Mesh(new THREE.TorusGeometry(21.5, 1.15, 10, 48), darkMetalMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = -0.3;
    citadel.add(innerRing);

    var innerRingTrim = new THREE.Mesh(new THREE.TorusGeometry(21.5, 0.22, 8, 48), coreEmissiveMat);
    innerRingTrim.rotation.x = Math.PI / 2;
    innerRingTrim.position.y = 0.85;
    citadel.add(innerRingTrim);

    var outerRing = new THREE.Mesh(new THREE.TorusGeometry(32.5, 1.45, 10, 64), hullMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -0.6;
    citadel.add(outerRing);

    var outerRingTrim = new THREE.Mesh(new THREE.TorusGeometry(32.5, 0.25, 8, 64), goldTrimMat);
    outerRingTrim.rotation.x = Math.PI / 2;
    outerRingTrim.position.y = 0.85;
    citadel.add(outerRingTrim);

    // Radial bridges, giant metallic-hydrogen turbines, and lightning towers
    var turbines = [];
    var lightningNodes = [];
    var dockSkimmers = [];
    var spokeCount = 6;

    for (var i = 0; i < spokeCount; i++) {
      var angle = (i / spokeCount) * Math.PI * 2;
      var cosA = Math.cos(angle);
      var sinA = Math.sin(angle);

      // Radial bridge spanning from main deck (r=11) to outer ring (r=32.5)
      var bridgeGroup = new THREE.Group();
      bridgeGroup.rotation.y = -angle;

      var bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.55, 2.4), darkMetalMat);
      bridgeDeck.position.set(21.8, 0.1, 0);
      bridgeDeck.receiveShadow = true;
      bridgeGroup.add(bridgeDeck);

      var railL = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.22, 0.16), coreEmissiveMat);
      railL.position.set(21.8, 0.55, 1.12);
      bridgeGroup.add(railL);

      var railR = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.22, 0.16), coreEmissiveMat);
      railR.position.set(21.8, 0.55, -1.12);
      bridgeGroup.add(railR);

      citadel.add(bridgeGroup);

      // Giant Metallic-Hydrogen Harvester Turbine between rings (r = 26.5, offset angle)
      var tAngle = angle + Math.PI / spokeCount;
      var tGroup = new THREE.Group();
      tGroup.position.set(Math.cos(tAngle) * 26.5, -0.4, Math.sin(tAngle) * 26.5);
      tGroup.lookAt(0, baseY - 0.4, 0);

      var shroud = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.65, 12, 24), hullMat);
      tGroup.add(shroud);

      var coreHub = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12), coreEmissiveMat);
      tGroup.add(coreHub);

      var rotor = new THREE.Group();
      for (var b = 0; b < 6; b++) {
        var blade = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 0.14), goldTrimMat);
        var bAng = (b / 6) * Math.PI * 2;
        blade.position.set(Math.cos(bAng) * 1.65, Math.sin(bAng) * 1.65, 0);
        blade.rotation.z = bAng + 0.35;
        rotor.add(blade);
      }
      tGroup.add(rotor);
      turbines.push(rotor);
      citadel.add(tGroup);

      // Lightning Harvester Tower at outer ring vertex (r = 32.5)
      var towerX = cosA * 32.5;
      var towerZ = sinA * 32.5;
      var tower = new THREE.Group();
      tower.position.set(towerX, 0.6, towerZ);

      var pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.8, 13.5, 6), darkMetalMat);
      pylon.position.y = 6.75;
      tower.add(pylon);

      for (var c = 0; c < 3; c++) {
        var coil = new THREE.Mesh(new THREE.TorusGeometry(1.4 - c * 0.25, 0.18, 8, 20), goldTrimMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.y = 8.5 + c * 2.1;
        tower.add(coil);
      }

      var tipOrb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), arcMat);
      tipOrb.position.y = 14.2;
      tower.add(tipOrb);
      lightningNodes.push(tipOrb);

      // Lightning energy beam from tower tip toward central spire
      var startVec = new THREE.Vector3(towerX, 14.8, towerZ);
      var endVec = new THREE.Vector3(0, 9.4, 0);
      var beamLen = startVec.distanceTo(endVec);
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, beamLen, 6), arcMat);
      beam.position.copy(startVec).lerp(endVec, 0.5);
      beam.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        endVec.clone().sub(startVec).normalize()
      );
      citadel.add(beam);
      citadel.add(tower);

      // Docked atmospheric skimmer craft on inner ring
      if (i % 2 === 0) {
        var skimmer = new THREE.Group();
        skimmer.position.set(Math.cos(tAngle) * 21.5, 1.2, Math.sin(tAngle) * 21.5);
        skimmer.rotation.y = -tAngle;
        var craftHull = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.6, 4), goldTrimMat);
        craftHull.rotation.z = Math.PI / 2;
        skimmer.add(craftHull);
        var engineGlow = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), coreEmissiveMat);
        engineGlow.position.x = -1.7;
        skimmer.add(engineGlow);
        dockSkimmers.push({ mesh: skimmer, baseY: 1.2, phase: i * 1.1 });
        citadel.add(skimmer);
      }
    }

    // Atmospheric lighting
    var coreLight = new THREE.PointLight(0xff8822, 3.4, 75, 1.4);
    coreLight.position.set(0, 10, 0);
    citadel.add(coreLight);

    var siphonLight = new THREE.PointLight(0xff5500, 2.8, 50, 1.5);
    siphonLight.position.set(0, -6.5, 0);
    citadel.add(siphonLight);

    return attachUpdater(root, function (dt, elapsed) {
      var t = elapsed || 0;
      for (var i = 0; i < turbines.length; i++) {
        turbines[i].rotation.z += dt * 3.8;
      }
      reactorRing.rotation.z += dt * 0.7;
      reactorRing.rotation.y += dt * 0.45;
      coreLight.intensity = 3.1 + Math.sin(t * 4.5) * 0.45;
      for (var j = 0; j < lightningNodes.length; j++) {
        var pulse = 0.85 + Math.sin(t * 7.0 + j * 1.4) * 0.25;
        lightningNodes[j].scale.setScalar(pulse);
      }
      for (var k = 0; k < dockSkimmers.length; k++) {
        dockSkimmers[k].mesh.position.y = dockSkimmers[k].baseY + Math.sin(t * 1.8 + dockSkimmers[k].phase) * 0.25;
      }
    });
  };

  // ============================================================================
  // 2. SOL-SATURN — Catedral Hexagonal de los Anillos (Saturno)
  // ============================================================================

  window.PlanetCivilizations["sol-saturn"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0) + 10;
    var tex = createPBRTextures(THREE, "saturn", 2, 2);

    var marbleMat = new THREE.MeshStandardMaterial({
      color: 0xd9b36c,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.16,
      metalness: 0.35,
      roughness: 0.32
    });

    var brassMat = new THREE.MeshStandardMaterial({
      color: 0xf2c14e,
      metalness: 0.86,
      roughness: 0.2
    });

    var amberCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xffb84d,
      emissive: 0xc96a00,
      emissiveIntensity: 0.95,
      metalness: 0.25,
      roughness: 0.14,
      transparent: true,
      opacity: 0.82
    });

    var walkwayGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0x805300,
      emissiveIntensity: 0.45,
      metalness: 0.15,
      roughness: 0.1,
      transparent: true,
      opacity: 0.56
    });

    var cathedral = new THREE.Group();
    cathedral.position.set(0, baseY, 0);
    root.add(cathedral);

    // Monumental 3-tier Hexagonal Plinth
    var tier1 = new THREE.Mesh(new THREE.CylinderGeometry(19, 21, 2.0, 6), marbleMat);
    tier1.receiveShadow = true;
    cathedral.add(tier1);

    var tier2 = new THREE.Mesh(new THREE.CylinderGeometry(14, 15.5, 1.8, 6), marbleMat);
    tier2.position.y = 1.9;
    tier2.receiveShadow = true;
    cathedral.add(tier2);

    var tier3 = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 1.5, 6), brassMat);
    tier3.position.y = 3.5;
    cathedral.add(tier3);

    // Central Hexagonal Sanctuary Dome
    var sanctuaryWall = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.4, 5.2, 6, 1, true), marbleMat);
    sanctuaryWall.position.y = 6.8;
    cathedral.add(sanctuaryWall);

    var sanctuaryDome = new THREE.Mesh(new THREE.ConeGeometry(7.2, 6.2, 6), amberCrystalMat);
    sanctuaryDome.position.y = 12.5;
    cathedral.add(sanctuaryDome);

    // 6 Hexagonal Corner Buttress Columns & Radial Translucent Walkways
    var floatingSpires = [];
    var hexSides = 6;
    for (var i = 0; i < hexSides; i++) {
      var ang = (i / hexSides) * Math.PI * 2;
      var cx = Math.cos(ang) * 12.8;
      var cz = Math.sin(ang) * 12.8;

      var col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 10.5, 6), marbleMat);
      col.position.set(cx, 7.2, cz);
      col.castShadow = true;
      cathedral.add(col);

      var cap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 3.2, 6), brassMat);
      cap.position.set(cx, 14.0, cz);
      cathedral.add(cap);

      var lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), amberCrystalMat);
      lantern.position.set(cx, 16.2, cz);
      cathedral.add(lantern);

      // Translucent radial walkway out to concentric spire rings (r = 34)
      var walkGroup = new THREE.Group();
      walkGroup.rotation.y = -ang;

      var walkway = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.3, 2.2), walkwayGlassMat);
      walkway.position.set(27.5, 0.6, 0);
      walkGroup.add(walkway);

      var edgeL = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.16, 0.14), brassMat);
      edgeL.position.set(27.5, 0.8, 1.1);
      walkGroup.add(edgeL);

      var edgeR = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.16, 0.14), brassMat);
      edgeR.position.set(27.5, 0.8, -1.1);
      walkGroup.add(edgeR);

      cathedral.add(walkGroup);
    }

    // Concentric rings of floating golden & amber ice spires
    var ringRadii = [25, 35];
    var ringCounts = [12, 18];
    for (var rIdx = 0; rIdx < ringRadii.length; rIdx++) {
      var rad = ringRadii[rIdx];
      var count = ringCounts[rIdx];

      var guideRing = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.25, 8, 6), walkwayGlassMat);
      guideRing.rotation.x = Math.PI / 2;
      guideRing.position.y = 0.6;
      cathedral.add(guideRing);

      for (var s = 0; s < count; s++) {
        var sAng = (s / count) * Math.PI * 2 + rIdx * 0.25;
        var spireGroup = new THREE.Group();
        var spireBaseY = 2.4 + (s % 2) * 1.4;
        spireGroup.position.set(Math.cos(sAng) * rad, spireBaseY, Math.sin(sAng) * rad);

        var matChoice = (s + rIdx) % 2 === 0 ? amberCrystalMat : brassMat;
        var topCone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.2, 6), matChoice);
        topCone.position.y = 2.6;
        spireGroup.add(topCone);

        var botCone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.2, 6), matChoice);
        botCone.rotation.x = Math.PI;
        botCone.position.y = -1.6;
        spireGroup.add(botCone);

        floatingSpires.push({
          group: spireGroup,
          baseY: spireBaseY,
          phase: s * 0.65 + rIdx
        });
        cathedral.add(spireGroup);
      }
    }

    // Giant Rotating-Ring Astrolabe above the cathedral
    var astrolabe = new THREE.Group();
    astrolabe.position.set(0, 21.5, 0);
    cathedral.add(astrolabe);

    var astroCore = new THREE.Mesh(new THREE.SphereGeometry(1.75, 20, 16), amberCrystalMat);
    astrolabe.add(astroCore);

    var astroRings = [];
    var astroSpecs = [
      { r: 4.2, tube: 0.24, tiltX: 0.4, tiltZ: 0.2 },
      { r: 6.0, tube: 0.22, tiltX: 1.1, tiltZ: -0.5 },
      { r: 7.8, tube: 0.26, tiltX: -0.7, tiltZ: 0.8 },
      { r: 9.6, tube: 0.20, tiltX: 1.5, tiltZ: 0.1 }
    ];
    for (var a = 0; a < astroSpecs.length; a++) {
      var spec = astroSpecs[a];
      var ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(spec.r, spec.tube, 10, 48),
        a % 2 === 0 ? brassMat : amberCrystalMat
      );
      ringMesh.rotation.set(spec.tiltX, 0, spec.tiltZ);
      var jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), amberCrystalMat);
      jewel.position.set(spec.r, 0, 0);
      ringMesh.add(jewel);
      astrolabe.add(ringMesh);
      astroRings.push(ringMesh);
    }

    // Lighting
    var templeLight = new THREE.PointLight(0xffbe55, 3.0, 65, 1.4);
    templeLight.position.set(0, 9, 0);
    cathedral.add(templeLight);

    var astroLight = new THREE.PointLight(0xffd980, 2.6, 55, 1.5);
    astroLight.position.set(0, 21.5, 0);
    cathedral.add(astroLight);

    return attachUpdater(root, function (dt, elapsed) {
      var t = elapsed || 0;
      for (var i = 0; i < astroRings.length; i++) {
        astroRings[i].rotation.y += dt * (0.35 + i * 0.14);
        astroRings[i].rotation.x += dt * (0.18 * (i % 2 === 0 ? 1 : -1));
      }
      for (var j = 0; j < floatingSpires.length; j++) {
        var sp = floatingSpires[j];
        sp.group.position.y = sp.baseY + Math.sin(t * 1.4 + sp.phase) * 0.55;
        sp.group.rotation.y += dt * 0.35;
      }
    });
  };

  // ============================================================================
  // 3. SOL-URANUS — Palacios de Cristal y Lluvia de Diamantes (Urano)
  // ============================================================================

  window.PlanetCivilizations["sol-uranus"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0) + 8;
    var tex = createPBRTextures(THREE, "uranus", 2, 2);

    var diamondMat = new THREE.MeshStandardMaterial({
      color: 0x8ef9ff,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.14,
      emissive: 0x00d9cc,
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.08,
      transparent: true,
      opacity: 0.78,
      flatShading: true
    });

    var palaceFrameMat = new THREE.MeshStandardMaterial({
      color: 0x2a7a8c,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.12,
      metalness: 0.78,
      roughness: 0.22
    });

    var mistMat = new THREE.MeshStandardMaterial({
      color: 0x62f2ff,
      emissive: 0x008b99,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.26,
      depthWrite: false
    });

    var site = new THREE.Group();
    site.position.set(0, baseY, 0);
    root.add(site);

    // Layered Cyan Mist Platforms
    var platSpecs = [
      { x: 0, y: 0, z: 0, r: 16.5 },
      { x: -18, y: 1.8, z: 10, r: 9.5 },
      { x: 18, y: -1.2, z: -10, r: 9.5 }
    ];
    var mistDiscs = [];
    for (var p = 0; p < platSpecs.length; p++) {
      var ps = platSpecs[p];
      var plat = new THREE.Mesh(new THREE.CylinderGeometry(ps.r, ps.r * 0.85, 1.1, 8), palaceFrameMat);
      plat.position.set(ps.x, ps.y, ps.z);
      plat.receiveShadow = true;
      site.add(plat);

      var mist = new THREE.Mesh(new THREE.CylinderGeometry(ps.r * 1.35, ps.r * 1.35, 0.25, 24), mistMat);
      mist.position.set(ps.x, ps.y - 0.65, ps.z);
      site.add(mist);
      mistDiscs.push(mist);
    }

    // 97-degree Tilted Crystal Palace Axis (in harmony with Uranus's 97.77 deg axial tilt)
    var tiltGroup = new THREE.Group();
    tiltGroup.position.set(0, 12.5, 0);
    tiltGroup.rotation.z = (97 * Math.PI) / 180;
    site.add(tiltGroup);

    // Central Crystal Palace Spine & Equatorial Ring
    var palaceSpine = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 22, 6), palaceFrameMat);
    tiltGroup.add(palaceSpine);

    var palaceRing = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.55, 8, 32), palaceFrameMat);
    palaceRing.rotation.x = Math.PI / 2;
    tiltGroup.add(palaceRing);

    var centralDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(4.8, 0), diamondMat);
    tiltGroup.add(centralDiamond);

    // Faceted Cyan Diamond Obelisks along the 97° axis and flanking platforms
    var obeliskCoords = [
      { x: 0, y: 14.5, z: 0, h: 10.5, r: 1.6, rx: 0 },
      { x: 0, y: -14.5, z: 0, h: 10.5, r: 1.6, rx: Math.PI },
      { x: 9.2, y: 0, z: 0, h: 7.5, r: 1.1, rx: 0 },
      { x: -9.2, y: 0, z: 0, h: 7.5, r: 1.1, rx: 0 },
      { x: 0, y: 0, z: 9.2, h: 7.5, r: 1.1, rx: 0 },
      { x: 0, y: 0, z: -9.2, h: 7.5, r: 1.1, rx: 0 }
    ];
    for (var o = 0; o < obeliskCoords.length; o++) {
      var oc = obeliskCoords[o];
      var ob = new THREE.Mesh(new THREE.ConeGeometry(oc.r, oc.h, 4), diamondMat);
      ob.position.set(oc.x, oc.y, oc.z);
      ob.rotation.x = oc.rx;
      tiltGroup.add(ob);
    }

    // Secondary 97°-tilted Diamond Obelisks on the side mist platforms
    for (var spIdx = 1; spIdx < platSpecs.length; spIdx++) {
      var sidePlat = platSpecs[spIdx];
      var sideObGroup = new THREE.Group();
      sideObGroup.position.set(sidePlat.x, sidePlat.y + 6.5, sidePlat.z);
      sideObGroup.rotation.z = (97 * Math.PI) / 180;

      var sideOb = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.5, 11.5, 4), diamondMat);
      sideObGroup.add(sideOb);

      var sideCollar = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.22, 8, 16), palaceFrameMat);
      sideCollar.rotation.x = Math.PI / 2;
      sideObGroup.add(sideCollar);

      site.add(sideObGroup);
    }

    // Floating Prisms & Diamond Rain
    var floatingPrisms = [];
    var rand = createRng(777);
    for (var f = 0; f < 26; f++) {
      var pAng = rand() * Math.PI * 2;
      var pRad = 8 + rand() * 24;
      var pY = 2 + rand() * 22;
      var pSize = 0.55 + rand() * 0.95;

      var geom = f % 2 === 0
        ? new THREE.OctahedronGeometry(pSize, 0)
        : new THREE.ConeGeometry(pSize * 0.8, pSize * 2.2, 3);
      var prism = new THREE.Mesh(geom, diamondMat);
      prism.position.set(Math.cos(pAng) * pRad, pY, Math.sin(pAng) * pRad);
      prism.rotation.set(rand() * Math.PI, rand() * Math.PI, (97 * Math.PI) / 180);

      floatingPrisms.push({
        mesh: prism,
        baseY: pY,
        phase: rand() * Math.PI * 2,
        speed: 0.6 + rand() * 1.1
      });
      site.add(prism);
    }

    // Turquoise crystalline lighting
    var crystalLight = new THREE.PointLight(0x33ffee, 3.2, 70, 1.4);
    crystalLight.position.set(0, 13, 0);
    site.add(crystalLight);

    var mistLight = new THREE.PointLight(0x00c8ff, 2.2, 50, 1.5);
    mistLight.position.set(0, 2, 0);
    site.add(mistLight);

    return attachUpdater(root, function (dt, elapsed) {
      var t = elapsed || 0;
      tiltGroup.rotation.x += dt * 0.14;
      for (var i = 0; i < mistDiscs.length; i++) {
        mistDiscs[i].rotation.y += dt * (0.2 + i * 0.08);
      }
      for (var j = 0; j < floatingPrisms.length; j++) {
        var fp = floatingPrisms[j];
        fp.mesh.position.y = fp.baseY + Math.sin(t * fp.speed + fp.phase) * 0.8;
        fp.mesh.rotation.y += dt * 0.9;
      }
    });
  };

  // ============================================================================
  // 4. SOL-NEPTUNE — Criociudadela Zafiro de los Vientos Supersónicos (Neptuno)
  // ============================================================================

  window.PlanetCivilizations["sol-neptune"] = function (root, THREE, planet, getHeightAt) {
    var baseY = safeHeight(getHeightAt, 0, 0) + 9;
    var tex = createPBRTextures(THREE, "neptune", 2, 3);

    var sapphireMat = new THREE.MeshStandardMaterial({
      color: 0x0f3285,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.18,
      metalness: 0.65,
      roughness: 0.28
    });

    var methaneIceMat = new THREE.MeshStandardMaterial({
      color: 0x7fd4ff,
      emissive: 0x0a4b99,
      emissiveIntensity: 0.55,
      metalness: 0.25,
      roughness: 0.14,
      transparent: true,
      opacity: 0.74
    });

    var electricBlueMat = new THREE.MeshStandardMaterial({
      color: 0x4de1ff,
      emissive: 0x00a2ff,
      emissiveIntensity: 2.5,
      metalness: 0.15,
      roughness: 0.2
    });

    var beamConeMat = new THREE.MeshBasicMaterial({
      color: 0x1eb8ff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    var citadel = new THREE.Group();
    citadel.position.set(0, baseY, 0);
    root.add(citadel);

    // Aerodynamic Cryo-Citadel Base
    var baseDeck = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 12.5, 2.0, 12), sapphireMat);
    baseDeck.receiveShadow = true;
    citadel.add(baseDeck);

    var windSplitter = new THREE.Mesh(new THREE.ConeGeometry(4.5, 12.0, 4), sapphireMat);
    windSplitter.rotation.z = -Math.PI / 2;
    windSplitter.position.set(16.5, 0, 0);
    citadel.add(windSplitter);

    // Deep Sapphire Aerodynamic Monoliths (swept into supersonic winds)
    for (var m = 0; m < 6; m++) {
      var mAng = (m / 6) * Math.PI * 2;
      var mRad = 11.5;
      var monolith = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13.5, 3.6), sapphireMat);
      monolith.position.set(Math.cos(mAng) * mRad, 7.2, Math.sin(mAng) * mRad);
      monolith.rotation.y = -mAng;
      monolith.rotation.z = -0.18; // Aerodynamic windward sweep
      monolith.castShadow = true;
      citadel.add(monolith);

      var edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 12.8, 0.28), electricBlueMat);
      edgeStrip.position.set(Math.cos(mAng) * (mRad + 0.6), 7.2, Math.sin(mAng) * (mRad + 0.6));
      edgeStrip.rotation.y = -mAng;
      edgeStrip.rotation.z = -0.18;
      citadel.add(edgeStrip);
    }

    // Methane Ice Arches spanning across the citadel
    for (var a = 0; a < 2; a++) {
      var arch = new THREE.Mesh(
        new THREE.TorusGeometry(13.5, 0.72, 10, 36, Math.PI),
        methaneIceMat
      );
      arch.position.y = 1.0;
      arch.rotation.y = (a * Math.PI) / 2;
      citadel.add(arch);
    }

    // Luminous Vertical-Axis Wind Turbines
    var vawtRotors = [];
    for (var tIdx = 0; tIdx < 6; tIdx++) {
      var tAng = (tIdx / 6) * Math.PI * 2 + Math.PI / 6;
      var tRad = 19.5;
      var turb = new THREE.Group();
      turb.position.set(Math.cos(tAng) * tRad, 1.0, Math.sin(tAng) * tRad);

      var spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 9.5, 10), electricBlueMat);
      spindle.position.y = 4.75;
      turb.add(spindle);

      var topCap = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.16, 8, 24), sapphireMat);
      topCap.rotation.x = Math.PI / 2;
      topCap.position.y = 9.2;
      turb.add(topCap);

      var rotor = new THREE.Group();
      for (var bl = 0; bl < 3; bl++) {
        var bAng = (bl / 3) * Math.PI * 2;
        var blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.6, 0.9), methaneIceMat);
        blade.position.set(Math.cos(bAng) * 1.65, 4.75, Math.sin(bAng) * 1.65);
        blade.rotation.y = -bAng + 0.4;
        rotor.add(blade);
      }
      turb.add(rotor);
      vawtRotors.push(rotor);
      citadel.add(turb);
    }

    // Electric-Blue Storm Beacons (1 central + 2 outriggers)
    var beacons = [];
    var beaconSpecs = [
      { x: 0, z: 0, h: 21.0, r: 1.5 },
      { x: -16.0, z: 0, h: 14.0, r: 1.0 },
      { x: 16.0, z: 0, h: 14.0, r: 1.0 }
    ];
    for (var bIdx = 0; bIdx < beaconSpecs.length; bIdx++) {
      var bs = beaconSpecs[bIdx];
      var bGroup = new THREE.Group();
      bGroup.position.set(bs.x, 1.0, bs.z);

      var tower = new THREE.Mesh(new THREE.CylinderGeometry(bs.r * 0.55, bs.r, bs.h, 8), sapphireMat);
      tower.position.y = bs.h * 0.5;
      bGroup.add(tower);

      var lamp = new THREE.Mesh(new THREE.SphereGeometry(bs.r * 0.75, 14, 12), electricBlueMat);
      lamp.position.y = bs.h + 0.6;
      bGroup.add(lamp);

      var sweepGroup = new THREE.Group();
      sweepGroup.position.y = bs.h + 0.6;
      var beamCone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 22, 16, 1, true), beamConeMat);
      beamCone.rotation.z = Math.PI / 2;
      beamCone.position.x = 11.0;
      sweepGroup.add(beamCone);
      bGroup.add(sweepGroup);
      beacons.push(sweepGroup);

      citadel.add(bGroup);
    }

    // Supersonic wind-streak ribbons
    var windStreaks = [];
    var rand = createRng(909);
    for (var w = 0; w < 18; w++) {
      var streak = new THREE.Mesh(
        new THREE.BoxGeometry(5.5 + rand() * 5.0, 0.08, 0.12),
        electricBlueMat
      );
      streak.position.set(
        (rand() - 0.5) * 44,
        1.5 + rand() * 18,
        (rand() - 0.5) * 38
      );
      windStreaks.push({
        mesh: streak,
        speed: 22 + rand() * 18
      });
      citadel.add(streak);
    }

    // Electric-blue lighting
    var mainBeaconLight = new THREE.PointLight(0x1eb8ff, 3.6, 80, 1.4);
    mainBeaconLight.position.set(0, 22, 0);
    citadel.add(mainBeaconLight);

    var plazaLight = new THREE.PointLight(0x0066ff, 2.4, 50, 1.5);
    plazaLight.position.set(0, 5, 0);
    citadel.add(plazaLight);

    return attachUpdater(root, function (dt) {
      for (var i = 0; i < vawtRotors.length; i++) {
        vawtRotors[i].rotation.y += dt * 5.2;
      }
      for (var j = 0; j < beacons.length; j++) {
        beacons[j].rotation.y += dt * (1.1 + j * 0.45);
      }
      for (var k = 0; k < windStreaks.length; k++) {
        var ws = windStreaks[k];
        ws.mesh.position.x -= dt * ws.speed;
        if (ws.mesh.position.x < -26) {
          ws.mesh.position.x = 26;
        }
      }
    });
  };
})();

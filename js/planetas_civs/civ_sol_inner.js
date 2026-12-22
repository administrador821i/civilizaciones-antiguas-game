(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  // =========================================================================
  // Utilidades Deterministas y Procedurales (PBR CanvasTexture + Terreno)
  // =========================================================================

  function createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt === "function") {
      const h = getHeightAt(x, z);
      return Number.isFinite(h) ? h : 0;
    }
    return 0;
  }

  function makeCanvasTexture(THREE, size, drawFn, repeatX, repeatY, isColor) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    drawFn(ctx, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    if (isColor && "colorSpace" in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function setShadow(mesh, cast, receive) {
    mesh.castShadow = cast !== false;
    mesh.receiveShadow = receive !== false;
    return mesh;
  }

  function addMesh(parent, geometry, material, x, y, z, cast, receive) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x || 0, y || 0, z || 0);
    setShadow(mesh, cast, receive);
    parent.add(mesh);
    return mesh;
  }

  // Conecta dos puntos 3D con un cilindro (vigas, cables, tirantes, columnas inclinadas)
  function addStrut(parent, THREE, p1, p2, radiusTop, radiusBot, material, radialSegments) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.0001) return null;
    const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, len, radialSegments || 8);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    setShadow(mesh, true, true);
    parent.add(mesh);
    return mesh;
  }

  // Haz luminoso volumétrico suave (faros, reflectores)
  function addLightBeam(parent, THREE, x, y, z, rTop, rBot, height, color, opacity, rotX, rotZ) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, height, 18, 1, true);
    geo.translate(0, height * 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.set(x, y, z);
    if (rotX) beam.rotation.x = rotX;
    if (rotZ) beam.rotation.z = rotZ;
    beam.castShadow = false;
    beam.receiveShadow = false;
    parent.add(beam);
    return beam;
  }

  // =========================================================================
  // Generadores de Texturas PBR Procedurales
  // =========================================================================

  function createBasaltGoldMaterials(THREE) {
    const rng = createRng(10101);
    const size = 256;

    // Color + Bump + Emissive sincronizados para grietas doradas en basalto
    const crackSegments = [];
    for (let i = 0; i < 24; i++) {
      let x = rng() * size;
      let y = rng() * size;
      const pts = [{ x: x, y: y }];
      const steps = 4 + Math.floor(rng() * 5);
      let angle = rng() * Math.PI * 2;
      for (let s = 0; s < steps; s++) {
        angle += (rng() - 0.5) * 1.1;
        x += Math.cos(angle) * (16 + rng() * 24);
        y += Math.sin(angle) * (16 + rng() * 24);
        pts.push({ x: x, y: y });
      }
      crackSegments.push({ pts: pts, width: 1.2 + rng() * 2.0 });
    }

    const colorTex = makeCanvasTexture(THREE, size, function (ctx) {
      ctx.fillStyle = "#1b191f";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1800; i++) {
        const g = 20 + Math.floor(rng() * 28);
        ctx.fillStyle = "rgb(" + g + "," + (g - 2) + "," + (g + 4) + ")";
        ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 4, 2 + rng() * 4);
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < crackSegments.length; i++) {
        const seg = crackSegments[i];
        ctx.strokeStyle = "rgba(255, 165, 30, 0.55)";
        ctx.lineWidth = seg.width * 2.4;
        ctx.beginPath();
        ctx.moveTo(seg.pts[0].x, seg.pts[0].y);
        for (let p = 1; p < seg.pts.length; p++) ctx.lineTo(seg.pts[p].x, seg.pts[p].y);
        ctx.stroke();

        ctx.strokeStyle = "#ffe074";
        ctx.lineWidth = seg.width * 0.85;
        ctx.stroke();
      }
    }, 2, 2, true);

    const bumpTex = makeCanvasTexture(THREE, size, function (ctx) {
      ctx.fillStyle = "#909090";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1600; i++) {
        const v = 100 + Math.floor(rng() * 90);
        ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
        ctx.fillRect(rng() * size, rng() * size, 3, 3);
      }
      ctx.strokeStyle = "#151515";
      ctx.lineCap = "round";
      for (let i = 0; i < crackSegments.length; i++) {
        const seg = crackSegments[i];
        ctx.lineWidth = seg.width * 2.0;
        ctx.beginPath();
        ctx.moveTo(seg.pts[0].x, seg.pts[0].y);
        for (let p = 1; p < seg.pts.length; p++) ctx.lineTo(seg.pts[p].x, seg.pts[p].y);
        ctx.stroke();
      }
    }, 2, 2, false);

    const emissiveTex = makeCanvasTexture(THREE, size, function (ctx) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, size, size);
      ctx.lineCap = "round";
      for (let i = 0; i < crackSegments.length; i++) {
        const seg = crackSegments[i];
        ctx.strokeStyle = "#ff9914";
        ctx.lineWidth = seg.width * 1.6;
        ctx.beginPath();
        ctx.moveTo(seg.pts[0].x, seg.pts[0].y);
        for (let p = 1; p < seg.pts.length; p++) ctx.lineTo(seg.pts[p].x, seg.pts[p].y);
        ctx.stroke();
      }
    }, 2, 2, true);

    const basaltCracked = new THREE.MeshStandardMaterial({
      map: colorTex,
      bumpMap: bumpTex,
      bumpScale: 0.16,
      emissiveMap: emissiveTex,
      emissive: new THREE.Color(0xffaa22),
      emissiveIntensity: 1.15,
      roughness: 0.82,
      metalness: 0.18
    });

    const solarGoldTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, "#ffd86b");
      grad.addColorStop(0.5, "#f3b133");
      grad.addColorStop(1, "#c87e16");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(90, 48, 5, 0.35)";
      ctx.lineWidth = 2;
      for (let g = 32; g < s; g += 32) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(s, g);
        ctx.stroke();
      }
    }, 2, 2, true);

    const solarGoldBump = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#c0c0c0";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#404040";
      ctx.lineWidth = 3;
      for (let g = 32; g < s; g += 32) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(s, g);
        ctx.stroke();
      }
    }, 2, 2, false);

    const burnishedCopper = new THREE.MeshStandardMaterial({
      map: solarGoldTex,
      bumpMap: solarGoldBump,
      bumpScale: 0.05,
      color: 0xe68b44,
      metalness: 0.88,
      roughness: 0.24
    });

    const mirrorGold = new THREE.MeshStandardMaterial({
      map: solarGoldTex,
      bumpMap: solarGoldBump,
      bumpScale: 0.02,
      color: 0xffdf7a,
      metalness: 0.96,
      roughness: 0.11,
      side: THREE.DoubleSide
    });

    const plazaTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#26232c";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#d99b30";
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, s - 12, s - 12);
      ctx.strokeStyle = "#484254";
      ctx.lineWidth = 2;
      for (let i = 32; i < s; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(s, i);
        ctx.stroke();
      }
    }, 4, 4, true);

    const plazaMat = new THREE.MeshStandardMaterial({
      map: plazaTex,
      bumpMap: solarGoldBump,
      bumpScale: 0.06,
      roughness: 0.65,
      metalness: 0.32
    });

    const plasmaCore = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xffb833,
      emissiveIntensity: 2.2,
      roughness: 0.1,
      metalness: 0.1
    });

    return {
      basaltCracked: basaltCracked,
      burnishedCopper: burnishedCopper,
      mirrorGold: mirrorGold,
      plazaMat: plazaMat,
      plasmaCore: plasmaCore
    };
  }

  function createVenusMaterials(THREE) {
    const rng = createRng(20202);

    const goldDeckTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      const grad = ctx.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s * 0.7);
      grad.addColorStop(0, "#ffe49e");
      grad.addColorStop(0.6, "#dca43e");
      grad.addColorStop(1, "#a8701d");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(255, 245, 210, 0.45)";
      ctx.lineWidth = 2;
      for (let r = 24; r < s / 2; r += 28) {
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(95, 55, 10, 0.35)";
      for (let a = 0; a < 8; a++) {
        const ang = (a * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(s / 2, s / 2);
        ctx.lineTo(s / 2 + Math.cos(ang) * s, s / 2 + Math.sin(ang) * s);
        ctx.stroke();
      }
    }, 1, 1, true);

    const goldBump = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#b0b0b0";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#454545";
      ctx.lineWidth = 2;
      for (let r = 24; r < s / 2; r += 28) {
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }, 1, 1, false);

    const pearlDomeTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, "#fff4ea");
      grad.addColorStop(0.5, "#f7dcc8");
      grad.addColorStop(1, "#d9f0ef");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(218, 172, 92, 0.65)";
      ctx.lineWidth = 2;
      const step = 32;
      for (let y = 0; y <= s; y += step) {
        for (let x = 0; x <= s; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + step, y + step * 0.5);
          ctx.lineTo(x, y + step);
          ctx.stroke();
        }
      }
    }, 3, 2, true);

    const balloonTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#f5e3be";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = x % 64 === 0 ? "#d99b38" : "#f7ebd2";
        ctx.fillRect(x, 0, 16, s);
      }
      ctx.strokeStyle = "rgba(120, 75, 20, 0.4)";
      ctx.lineWidth = 2;
      for (let y = 32; y < s; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
      }
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(rng() * s, rng() * s, 4, 4);
      }
    }, 2, 1, true);

    return {
      goldHull: new THREE.MeshStandardMaterial({
        map: goldDeckTex,
        bumpMap: goldBump,
        bumpScale: 0.06,
        metalness: 0.85,
        roughness: 0.24
      }),
      goldTrim: new THREE.MeshStandardMaterial({
        color: 0xffd166,
        metalness: 0.92,
        roughness: 0.18
      }),
      pearlGlass: new THREE.MeshStandardMaterial({
        map: pearlDomeTex,
        color: 0xfff0e6,
        emissive: 0xffc994,
        emissiveIntensity: 0.28,
        roughness: 0.16,
        metalness: 0.2,
        transparent: true,
        opacity: 0.68
      }),
      balloonSilk: new THREE.MeshStandardMaterial({
        map: balloonTex,
        bumpMap: goldBump,
        bumpScale: 0.04,
        roughness: 0.48,
        metalness: 0.25
      }),
      beaconGlow: new THREE.MeshStandardMaterial({
        color: 0xfff8dc,
        emissive: 0xffc44d,
        emissiveIntensity: 2.4,
        roughness: 0.1
      }),
      bridgeDeck: new THREE.MeshStandardMaterial({
        color: 0x8f5d24,
        metalness: 0.55,
        roughness: 0.42
      })
    };
  }

  function createMarsMaterials(THREE) {
    const rng = createRng(30303);

    const sandstoneTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#9e4328";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        const shade = Math.floor((rng() - 0.5) * 26);
        ctx.fillStyle = "rgb(" + (158 + shade) + "," + (68 + Math.floor(shade * 0.5)) + "," + (40 + Math.floor(shade * 0.3)) + ")";
        ctx.fillRect(0, y, s, 14);
        ctx.fillStyle = "rgba(65, 22, 12, 0.45)";
        ctx.fillRect(0, y + 14, s, 2);
        const offset = (y / 16) % 2 === 0 ? 0 : 24;
        for (let x = offset; x < s; x += 48) {
          ctx.fillRect(x, y, 2, 16);
        }
      }
    }, 3, 2, true);

    const sandstoneBump = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#b8b8b8";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = "#484848";
        ctx.fillRect(0, y + 14, s, 2);
        const offset = (y / 16) % 2 === 0 ? 0 : 24;
        for (let x = offset; x < s; x += 48) {
          ctx.fillRect(x, y, 2, 16);
        }
      }
      for (let i = 0; i < 1200; i++) {
        const v = 130 + Math.floor(rng() * 70);
        ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
        ctx.fillRect(rng() * s, rng() * s, 2, 2);
      }
    }, 3, 2, false);

    const redBasaltTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#3f1814";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(110, 38, 25, 0.35)" : "rgba(30, 10, 8, 0.4)";
        ctx.fillRect(rng() * s, rng() * s, 3, 3);
      }
      ctx.strokeStyle = "#e8ad3a";
      ctx.lineWidth = 3;
      for (let y = 32; y < s; y += 64) {
        ctx.strokeRect(14, y, s - 28, 36);
      }
    }, 1, 3, true);

    const waterTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, "#0fc4ba");
      grad.addColorStop(0.5, "#3df2e6");
      grad.addColorStop(1, "#0aa8a0");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(210, 255, 252, 0.55)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 28; i++) {
        const cx = rng() * s;
        const cy = rng() * s;
        ctx.beginPath();
        ctx.arc(cx, cy, 8 + rng() * 18, 0, Math.PI * 1.4);
        ctx.stroke();
      }
    }, 3, 1, true);

    const foliageTex = makeCanvasTexture(THREE, 256, function (ctx, s) {
      ctx.fillStyle = "#198c3c";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const g = 130 + Math.floor(rng() * 110);
        ctx.fillStyle = "rgb(" + Math.floor(g * 0.25) + "," + g + "," + Math.floor(g * 0.4) + ")";
        ctx.beginPath();
        ctx.arc(rng() * s, rng() * s, 2 + rng() * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 2, 2, true);

    return {
      sandstone: new THREE.MeshStandardMaterial({
        map: sandstoneTex,
        bumpMap: sandstoneBump,
        bumpScale: 0.12,
        roughness: 0.85,
        metalness: 0.08
      }),
      redBasaltGold: new THREE.MeshStandardMaterial({
        map: redBasaltTex,
        bumpMap: sandstoneBump,
        bumpScale: 0.08,
        roughness: 0.55,
        metalness: 0.35
      }),
      goldTrim: new THREE.MeshStandardMaterial({
        color: 0xf2b844,
        metalness: 0.9,
        roughness: 0.2
      }),
      bronze: new THREE.MeshStandardMaterial({
        color: 0xb06b35,
        metalness: 0.8,
        roughness: 0.32
      }),
      domeGlass: new THREE.MeshStandardMaterial({
        color: 0xd9fff8,
        emissive: 0x30a868,
        emissiveIntensity: 0.18,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.42
      }),
      foliage: new THREE.MeshStandardMaterial({
        map: foliageTex,
        emissive: 0x1ee868,
        emissiveIntensity: 0.48,
        roughness: 0.65,
        metalness: 0.05
      }),
      turquoiseWater: new THREE.MeshStandardMaterial({
        map: waterTex,
        emissive: 0x1cf0e0,
        emissiveMap: waterTex,
        emissiveIntensity: 0.85,
        roughness: 0.15,
        metalness: 0.18
      })
    };
  }

  // =========================================================================
  // 1. MERCURIO — Ciudadela Solar de Heliópolis (en el terminador)
  // =========================================================================

  window.PlanetCivilizations["sol-mercury"] = function (root, THREE, planet, getHeightAt) {
    const mats = createBasaltGoldMaterials(THREE);
    const centerY = safeHeight(getHeightAt, 0, 0);

    // --- Plaza caminable central asentada sobre getHeightAt ---
    const plazaGroup = new THREE.Group();
    root.add(plazaGroup);

    // Basamento profundo para que no flote en terrenos irregulares
    addMesh(
      plazaGroup,
      new THREE.CylinderGeometry(18.5, 20.5, 6.0, 16),
      mats.basaltCracked,
      0, centerY - 2.6, 0,
      true, true
    );
    // Cubierta caminable superior
    addMesh(
      plazaGroup,
      new THREE.CylinderGeometry(17.8, 18.2, 0.55, 16),
      mats.plazaMat,
      0, centerY + 0.45, 0,
      true, true
    );
    // Anillos solares incrustados en el suelo de la plaza
    const ringRadii = [5.5, 10.2, 14.8];
    for (let i = 0; i < ringRadii.length; i++) {
      const ring = addMesh(
        plazaGroup,
        new THREE.TorusGeometry(ringRadii[i], 0.16, 8, 48),
        mats.mirrorGold,
        0, centerY + 0.74, 0,
        false, true
      );
      ring.rotation.x = Math.PI * 0.5;
    }

    // 8 calzadas radiales con luminarias térmicas
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const walkway = addMesh(
        plazaGroup,
        new THREE.BoxGeometry(1.8, 0.18, 13.0),
        mats.burnishedCopper,
        Math.sin(ang) * 9.5, centerY + 0.7, Math.cos(ang) * 9.5,
        false, true
      );
      walkway.rotation.y = ang;

      // Bolardo solar en el borde de la plaza
      const bx = Math.sin(ang) * 16.2;
      const bz = Math.cos(ang) * 16.2;
      addMesh(plazaGroup, new THREE.CylinderGeometry(0.32, 0.48, 1.8, 6), mats.basaltCracked, bx, centerY + 1.5, bz, true, true);
      addMesh(plazaGroup, new THREE.OctahedronGeometry(0.34, 0), mats.plasmaCore, bx, centerY + 2.65, bz, false, false);
    }

    // --- Obelisco Térmico Central ---
    const obeliskGroup = new THREE.Group();
    obeliskGroup.position.set(0, centerY + 0.7, 0);
    root.add(obeliskGroup);

    // Pedestal escalonado
    addMesh(obeliskGroup, new THREE.CylinderGeometry(3.6, 4.4, 1.4, 8), mats.basaltCracked, 0, 0.7, 0, true, true);
    addMesh(obeliskGroup, new THREE.CylinderGeometry(2.6, 3.2, 1.2, 8), mats.burnishedCopper, 0, 2.0, 0, true, true);
    // Fuste del obelisco (4 caras)
    addMesh(obeliskGroup, new THREE.CylinderGeometry(0.65, 1.75, 14.5, 4), mats.basaltCracked, 0, 9.8, 0, true, true);
    // Aletas disipadoras doradas alrededor del obelisco
    for (let f = 0; f < 4; f++) {
      const fang = (f * Math.PI) / 2 + Math.PI / 4;
      const fin = addMesh(
        obeliskGroup,
        new THREE.BoxGeometry(0.22, 11.5, 1.45),
        mats.mirrorGold,
        Math.sin(fang) * 1.45, 9.0, Math.cos(fang) * 1.45,
        true, true
      );
      fin.rotation.y = fang;
    }
    // Piramidión y núcleo térmico flotante
    addMesh(obeliskGroup, new THREE.ConeGeometry(0.95, 2.2, 4), mats.mirrorGold, 0, 18.1, 0, true, false);
    addMesh(obeliskGroup, new THREE.OctahedronGeometry(0.85, 0), mats.plasmaCore, 0, 20.4, 0, false, false);
    const gyro1 = addMesh(obeliskGroup, new THREE.TorusGeometry(1.65, 0.1, 8, 32), mats.mirrorGold, 0, 20.4, 0, true, false);
    gyro1.rotation.x = Math.PI * 0.35;
    const gyro2 = addMesh(obeliskGroup, new THREE.TorusGeometry(2.05, 0.08, 8, 32), mats.burnishedCopper, 0, 20.4, 0, true, false);
    gyro2.rotation.y = Math.PI * 0.4;
    gyro2.rotation.x = -Math.PI * 0.25;

    const obeliskLight = new THREE.PointLight(0xffb43b, 3.2, 42, 1.6);
    obeliskLight.position.set(0, 20.5, 0);
    obeliskGroup.add(obeliskLight);

    // --- Gran Espejo Parabólico Solar Dorado (orientado al Sol en el terminador) ---
    const mirrorBaseY = safeHeight(getHeightAt, 0, -16.5);
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(0, mirrorBaseY, -16.5);
    root.add(mirrorGroup);

    // Contrafuertes de basalto y cobre
    addMesh(mirrorGroup, new THREE.BoxGeometry(8.5, 4.5, 5.0), mats.basaltCracked, 0, 1.2, 0, true, true);
    addMesh(mirrorGroup, new THREE.CylinderGeometry(1.2, 1.8, 6.2, 8), mats.burnishedCopper, -3.0, 4.5, 0.4, true, true);
    addMesh(mirrorGroup, new THREE.CylinderGeometry(1.2, 1.8, 6.2, 8), mats.burnishedCopper, 3.0, 4.5, 0.4, true, true);

    // Perfil parabólico con LatheGeometry
    const dishHead = new THREE.Group();
    dishHead.position.set(0, 8.2, 0);
    dishHead.rotation.x = -Math.PI * 0.34; // Inclinado hacia el Sol bajo del horizonte
    mirrorGroup.add(dishHead);

    const parabolaPts = [];
    const dishRadius = 7.4;
    const focalLen = 5.2;
    for (let i = 0; i <= 14; i++) {
      const r = (i / 14) * dishRadius;
      const y = (r * r) / (4 * focalLen);
      parabolaPts.push(new THREE.Vector2(r, y));
    }
    const dishGeo = new THREE.LatheGeometry(parabolaPts, 36);
    addMesh(dishHead, dishGeo, mats.mirrorGold, 0, 0, 0, true, true);

    // Aro estructural trasero de cobre
    const rim = addMesh(
      dishHead,
      new THREE.TorusGeometry(dishRadius, 0.28, 10, 36),
      mats.burnishedCopper,
      0, (dishRadius * dishRadius) / (4 * focalLen), 0,
      true, true
    );
    rim.rotation.x = Math.PI * 0.5;

    // Trípode receptor focal frente al espejo
    const focusPt = new THREE.Vector3(0, focalLen, 0);
    const rimY = (dishRadius * dishRadius) / (4 * focalLen);
    for (let t = 0; t < 3; t++) {
      const tang = (t * Math.PI * 2) / 3;
      const anchor = new THREE.Vector3(Math.cos(tang) * dishRadius * 0.92, rimY * 0.92, Math.sin(tang) * dishRadius * 0.92);
      addStrut(dishHead, THREE, anchor, focusPt, 0.14, 0.2, mats.burnishedCopper, 6);
    }
    addMesh(dishHead, new THREE.SphereGeometry(0.95, 16, 16), mats.plasmaCore, 0, focalLen, 0, false, false);
    const focalLight = new THREE.PointLight(0xffcf5c, 4.0, 36, 1.5);
    focalLight.position.set(0, focalLen, 0);
    dishHead.add(focalLight);
    addLightBeam(dishHead, THREE, 0, focalLen, 0, 0.4, 2.2, 16, 0xffd269, 0.14, 0, 0);

    // --- Murallas de Basalto Oscuro con Grietas Doradas (12 segmentos + 4 portales) ---
    const wallRadius = 21.5;
    const wallSegments = 12;
    for (let i = 0; i < wallSegments; i++) {
      const ang = (i * Math.PI * 2) / wallSegments;
      const wx = Math.sin(ang) * wallRadius;
      const wz = Math.cos(ang) * wallRadius;
      const wy = safeHeight(getHeightAt, wx, wz);

      // Dejar 3 portales monumentales abiertos (Sur, Este, Oeste; Norte lo ocupa el Gran Espejo)
      if (i === 0 || i === 3 || i === 9) {
        const gateGroup = new THREE.Group();
        gateGroup.position.set(wx, wy, wz);
        gateGroup.rotation.y = ang;
        root.add(gateGroup);
        addMesh(gateGroup, new THREE.BoxGeometry(2.2, 7.5, 2.8), mats.basaltCracked, -3.2, 2.6, 0, true, true);
        addMesh(gateGroup, new THREE.BoxGeometry(2.2, 7.5, 2.8), mats.basaltCracked, 3.2, 2.6, 0, true, true);
        addMesh(gateGroup, new THREE.BoxGeometry(9.2, 1.8, 3.1), mats.burnishedCopper, 0, 6.8, 0, true, true);
        addMesh(gateGroup, new THREE.OctahedronGeometry(0.6, 0), mats.plasmaCore, 0, 8.4, 0, false, false);
      } else if (i !== 6) {
        const wall = addMesh(
          root,
          new THREE.BoxGeometry(8.2, 5.8, 2.4),
          mats.basaltCracked,
          wx, wy + 1.8, wz,
          true, true
        );
        wall.rotation.y = ang;
        // Almenas doradas superiores
        const cap = addMesh(
          root,
          new THREE.BoxGeometry(8.5, 0.55, 2.7),
          mats.burnishedCopper,
          wx, wy + 4.85, wz,
          true, true
        );
        cap.rotation.y = ang;
      }
    }

    // --- 6 Torres Reflectoras de Cobre/Oro Bruñido ---
    const towerCount = 6;
    for (let i = 0; i < towerCount; i++) {
      const ang = (i * Math.PI * 2) / towerCount + Math.PI / 6;
      const tx = Math.sin(ang) * 18.2;
      const tz = Math.cos(ang) * 18.2;
      const ty = safeHeight(getHeightAt, tx, tz);

      const tGroup = new THREE.Group();
      tGroup.position.set(tx, ty, tz);
      tGroup.lookAt(0, ty, 0);
      root.add(tGroup);

      addMesh(tGroup, new THREE.CylinderGeometry(1.7, 2.3, 4.5, 8), mats.basaltCracked, 0, 1.2, 0, true, true);
      addMesh(tGroup, new THREE.CylinderGeometry(1.05, 1.45, 7.5, 8), mats.burnishedCopper, 0, 7.0, 0, true, true);
      addMesh(tGroup, new THREE.CylinderGeometry(1.6, 1.2, 0.8, 8), mats.mirrorGold, 0, 11.0, 0, true, true);

      // Espejo reflector superior inclinado hacia el obelisco central
      const reflector = addMesh(tGroup, new THREE.CylinderGeometry(1.75, 1.75, 0.25, 16), mats.mirrorGold, 0, 12.6, 0.3, true, true);
      reflector.rotation.x = Math.PI * 0.35;
      addMesh(tGroup, new THREE.SphereGeometry(0.45, 10, 10), mats.plasmaCore, 0, 12.9, 0.65, false, false);

      if (i % 2 === 0) {
        const tLight = new THREE.PointLight(0xffa938, 1.8, 22, 1.6);
        tLight.position.set(0, 13.2, 0.7);
        tGroup.add(tLight);
      }
    }
  };

  // =========================================================================
  // 2. VENUS — Ciudad Flotante Aerostática de Afrodita
  // =========================================================================

  window.PlanetCivilizations["sol-venus"] = function (root, THREE, planet, getHeightAt) {
    const mats = createVenusMaterials(THREE);
    const baseY = safeHeight(getHeightAt, 0, 0) + 14;

    // Helper para construir un dirigible/globo aerostático de sustentación
    function buildAerostat(parent, rx, ry, rz, x, y, z) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);

      const env = addMesh(g, new THREE.SphereGeometry(1, 24, 18), mats.balloonSilk, 0, 0, 0, true, true);
      env.scale.set(rx, ry, rz);

      // Bandas de refuerzo doradas
      const band1 = addMesh(g, new THREE.TorusGeometry(rx * 0.99, 0.14, 8, 32), mats.goldTrim, 0, 0, 0, true, false);
      band1.rotation.x = Math.PI * 0.5;
      const band2 = addMesh(g, new THREE.TorusGeometry(rx * 0.85, 0.11, 8, 32), mats.goldTrim, 0, ry * 0.45, 0, true, false);
      band2.rotation.x = Math.PI * 0.5;

      // Quilla inferior luminosa
      addMesh(g, new THREE.CylinderGeometry(rx * 0.25, rx * 0.1, ry * 0.35, 8), mats.goldHull, 0, -ry - 0.35, 0, true, true);
      return g;
    }

    // Helper para plataforma aerostática con domo nacarado y globo inferior
    function buildPlatform(x, y, z, radius, domeRadius, hasBeacon) {
      const pGroup = new THREE.Group();
      pGroup.position.set(x, y, z);
      root.add(pGroup);

      // Cubierta principal y casco cónico invertido
      addMesh(pGroup, new THREE.CylinderGeometry(radius, radius * 0.92, 0.9, 24), mats.goldHull, 0, 0, 0, true, true);
      addMesh(pGroup, new THREE.CylinderGeometry(radius * 0.88, radius * 0.25, radius * 0.42, 16), mats.goldTrim, 0, -radius * 0.24 - 0.2, 0, true, true);
      // Balaustrada perimetral
      const rail = addMesh(pGroup, new THREE.TorusGeometry(radius * 0.96, 0.12, 8, 36), mats.goldTrim, 0, 0.95, 0, true, false);
      rail.rotation.x = Math.PI * 0.5;

      // Domo de cristal nacarado
      const dome = addMesh(
        pGroup,
        new THREE.SphereGeometry(domeRadius, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        mats.pearlGlass,
        0, 0.45, 0,
        false, true
      );
      dome.renderOrder = 2;

      // Costillas meridianas doradas sobre el domo
      for (let r = 0; r < 6; r++) {
        const rib = addMesh(
          pGroup,
          new THREE.TorusGeometry(domeRadius * 1.01, 0.08, 6, 28, Math.PI),
          mats.goldTrim,
          0, 0.45, 0,
          true, false
        );
        rib.rotation.y = (r * Math.PI) / 6;
      }

      // Aguja superior del domo
      addMesh(pGroup, new THREE.ConeGeometry(0.45, domeRadius * 0.75, 8), mats.goldTrim, 0, domeRadius + 0.6, 0, true, false);
      addMesh(pGroup, new THREE.SphereGeometry(0.32, 10, 10), mats.beaconGlow, 0, domeRadius * 1.38 + 0.6, 0, false, false);

      // Luz cálida interior del domo
      const innerLight = new THREE.PointLight(0xffd28a, 2.2, radius * 3.2, 1.5);
      innerLight.position.set(0, domeRadius * 0.55, 0);
      pGroup.add(innerLight);

      // Globo de sustentación debajo de la plataforma + cables tensores
      const dropY = -radius * 0.95 - 2.6;
      buildAerostat(pGroup, radius * 0.58, radius * 0.42, radius * 0.58, 0, dropY, 0);
      for (let c = 0; c < 4; c++) {
        const cang = (c * Math.PI) / 2 + Math.PI / 4;
        const pTop = new THREE.Vector3(Math.cos(cang) * radius * 0.72, -0.5, Math.sin(cang) * radius * 0.72);
        const pBot = new THREE.Vector3(Math.cos(cang) * radius * 0.45, dropY + radius * 0.15, Math.sin(cang) * radius * 0.45);
        addStrut(pGroup, THREE, pTop, pBot, 0.08, 0.08, mats.goldTrim, 6);
      }

      // Faro luminoso atravesando la bruma dorada
      if (hasBeacon) {
        const bx = radius * 0.75;
        addMesh(pGroup, new THREE.CylinderGeometry(0.35, 0.65, 6.5, 8), mats.goldTrim, bx, 3.6, 0, true, true);
        addMesh(pGroup, new THREE.SphereGeometry(0.65, 12, 12), mats.beaconGlow, bx, 7.1, 0, false, false);
        const bLight = new THREE.PointLight(0xffe082, 3.5, 38, 1.4);
        bLight.position.set(bx, 7.2, 0);
        pGroup.add(bLight);
        // Haces de luz atravesando la bruma hacia arriba y diagonalmente
        addLightBeam(pGroup, THREE, bx, 7.2, 0, 0.35, 3.4, 20, 0xffdf7a, 0.16, 0.28, -0.35);
        addLightBeam(pGroup, THREE, bx, 7.2, 0, 0.35, 2.8, 18, 0xffdf7a, 0.12, -2.6, 0.25);
      }

      return pGroup;
    }

    // --- Plataforma Central de Afrodita ---
    buildPlatform(0, baseY, 0, 10.5, 6.0, false);

    // Gran Faro Central sobre la cúpula principal
    addMesh(root, new THREE.SphereGeometry(0.85, 16, 16), mats.beaconGlow, 0, baseY + 9.2, 0, false, false);
    const mainBeaconLight = new THREE.PointLight(0xffe699, 4.0, 50, 1.4);
    mainBeaconLight.position.set(0, baseY + 9.5, 0);
    root.add(mainBeaconLight);
    addLightBeam(root, THREE, 0, baseY + 9.2, 0, 0.5, 4.2, 24, 0xffe49c, 0.15, 0, 0);

    // 4 Globos auxiliares rodeando la quilla central
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2;
      const gx = Math.cos(ang) * 7.8;
      const gz = Math.sin(ang) * 7.8;
      buildAerostat(root, 2.4, 1.7, 2.4, gx, baseY - 6.2, gz);
      addStrut(
        root, THREE,
        new THREE.Vector3(Math.cos(ang) * 8.6, baseY - 0.3, Math.sin(ang) * 8.6),
        new THREE.Vector3(gx, baseY - 4.7, gz),
        0.1, 0.1, mats.goldTrim, 6
      );
    }

    // --- 4 Plataformas Satélite + Puentes Colgantes ---
    const satCount = 4;
    const satDist = 20.5;
    for (let i = 0; i < satCount; i++) {
      const ang = (i * Math.PI * 2) / satCount + Math.PI * 0.25;
      const sx = Math.cos(ang) * satDist;
      const sz = Math.sin(ang) * satDist;
      const sy = baseY + (i % 2 === 0 ? 0.8 : -0.7);
      const satRadius = 5.4;

      buildPlatform(sx, sy, sz, satRadius, 3.2, true);

      // Puente colgante catenario desde la plataforma central a la satélite
      const startPt = new THREE.Vector3(Math.cos(ang) * 10.2, baseY + 0.2, Math.sin(ang) * 10.2);
      const endPt = new THREE.Vector3(Math.cos(ang) * (satDist - satRadius + 0.3), sy + 0.2, Math.sin(ang) * (satDist - satRadius + 0.3));
      const midPt = new THREE.Vector3().addVectors(startPt, endPt).multiplyScalar(0.5);
      midPt.y -= 0.75; // Ligera catenaria descendente

      const deckCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
      const deckSteps = 10;
      const bridgeDir = new THREE.Vector3().subVectors(endPt, startPt).normalize();
      const sideVec = new THREE.Vector3(-bridgeDir.z, 0, bridgeDir.x);

      for (let d = 0; d < deckSteps; d++) {
        const t = (d + 0.5) / deckSteps;
        const pt = deckCurve.getPoint(t);
        const plank = addMesh(root, new THREE.BoxGeometry(1.5, 0.22, 1.35), mats.bridgeDeck, pt.x, pt.y, pt.z, true, true);
        plank.lookAt(deckCurve.getPoint(Math.min(1, t + 0.05)));
      }

      // Torres y cables catenarios laterales del puente
      for (let side = -1; side <= 1; side += 2) {
        const off = sideVec.clone().multiplyScalar(side * 0.85);
        const t1 = startPt.clone().add(off).add(new THREE.Vector3(0, 2.6, 0));
        const t2 = endPt.clone().add(off).add(new THREE.Vector3(0, 2.6, 0));
        addStrut(root, THREE, startPt.clone().add(off), t1, 0.12, 0.15, mats.goldTrim, 6);
        addStrut(root, THREE, endPt.clone().add(off), t2, 0.12, 0.15, mats.goldTrim, 6);

        const cableMid = midPt.clone().add(off).add(new THREE.Vector3(0, 0.9, 0));
        const cableCurve = new THREE.CatmullRomCurve3([t1, cableMid, t2]);
        const cableGeo = new THREE.TubeGeometry(cableCurve, 14, 0.06, 6, false);
        addMesh(root, cableGeo, mats.goldTrim, 0, 0, 0, true, false);
      }
    }

    // --- 2 Dirigibles Libres Patrullando Sobre la Ciudad ---
    for (let d = 0; d < 2; d++) {
      const dang = d * Math.PI + 0.6;
      const dx = Math.cos(dang) * 16.5;
      const dz = Math.sin(dang) * 16.5;
      const dy = baseY + 9.5 + d * 2.2;
      const ship = new THREE.Group();
      ship.position.set(dx, dy, dz);
      ship.rotation.y = -dang + Math.PI * 0.5;
      root.add(ship);

      const hull = addMesh(ship, new THREE.SphereGeometry(1, 18, 14), mats.balloonSilk, 0, 0, 0, true, true);
      hull.scale.set(1.5, 1.3, 3.6);
      addMesh(ship, new THREE.BoxGeometry(0.8, 0.65, 2.4), mats.goldHull, 0, -1.65, 0, true, true);
      addMesh(ship, new THREE.SphereGeometry(0.28, 8, 8), mats.beaconGlow, 0, -1.65, 1.35, false, false);
    }

    // --- Aguja Estratosférica y Ciudadela Superior de Nubes (Ref. Imagen 3) ---
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.82, roughness: 0.28 });
    const cyanDeckMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.8, roughness: 0.15 });
    // Anillo orbital exterior concéntrico a ras de nubes
    const outerCloudRing = addMesh(root, new THREE.TorusGeometry(28, 0.55, 8, 48), alloyMat, 0, baseY - 0.5, 0, true, true);
    outerCloudRing.rotation.x = Math.PI * 0.5;
    addMesh(root, new THREE.CylinderGeometry(0.75, 2.2, 24, 16), alloyMat, 0, baseY + 12, 0, true, true);
    // Platillo superior estratosférico
    const upperSaucer = new THREE.Group();
    upperSaucer.position.set(0, baseY + 24, 0);
    root.add(upperSaucer);
    addMesh(upperSaucer, new THREE.CylinderGeometry(9.5, 5.2, 1.8, 28), alloyMat, 0, 0, 0, true, true);
    addMesh(upperSaucer, new THREE.CylinderGeometry(6.8, 9.5, 1.1, 28), mats.goldHull, 0, 1.4, 0, true, true);
    const saucerRim = addMesh(upperSaucer, new THREE.TorusGeometry(9.5, 0.18, 8, 36), cyanDeckMat, 0, 0.1, 0, false, false);
    saucerRim.rotation.x = Math.PI * 0.5;
    for (let ant = 0; ant < 6; ant++) {
      const aa = (ant * Math.PI * 2) / 6;
      addMesh(upperSaucer, new THREE.CylinderGeometry(0.06, 0.1, 3.2, 6), alloyMat, Math.cos(aa) * 9.8, 0.8, Math.sin(aa) * 9.8, false, false);
      addMesh(upperSaucer, new THREE.SphereGeometry(0.18, 6, 6), cyanDeckMat, Math.cos(aa) * 9.8, 2.4, Math.sin(aa) * 9.8, false, false);
    }

    // 2 Agujas Ascensores Espaciales Lejanas perforando la estratosfera
    [[-46, -54, 68], [52, -48, 58]].forEach(function (sp) {
      addMesh(root, new THREE.CylinderGeometry(0.18, 1.35, sp[2], 10), alloyMat, sp[0], baseY + sp[2] * 0.42, sp[1], false, false);
      addMesh(root, new THREE.CylinderGeometry(2.6, 1.8, 1.2, 12), cyanDeckMat, sp[0], baseY + sp[2] * 0.45, sp[1], false, false);
    });

    // 3 Cazas Delta-Wing Patrullando en Vuelo Vivo
    const fighters = [];
    for (let f = 0; f < 3; f++) {
      const fg = new THREE.Group();
      const body = addMesh(fg, new THREE.ConeGeometry(0.45, 2.8, 4), alloyMat, 0, 0, 0, false, false);
      body.rotation.x = Math.PI * 0.5;
      addMesh(fg, new THREE.BoxGeometry(2.8, 0.08, 1.1), mats.goldHull, 0, 0, 0.35, false, false);
      addMesh(fg, new THREE.SphereGeometry(0.22, 8, 8), cyanDeckMat, 0, 0, 1.35, false, false);
      root.add(fg);
      fighters.push({ grp: fg, r: 22 + f * 6, y: baseY + 16 + f * 4.5, spd: 0.35 + f * 0.12, phase: f * 2.1 });
    }
    const prevVenusUpdate = root.userData.update;
    root.userData.update = function (elapsed, dt) {
      if (prevVenusUpdate) prevVenusUpdate(elapsed, dt);
      for (let i = 0; i < fighters.length; i++) {
        const ft = fighters[i];
        const a = elapsed * ft.spd + ft.phase;
        ft.grp.position.set(Math.cos(a) * ft.r, ft.y + Math.sin(elapsed * 1.4 + i) * 0.8, Math.sin(a) * ft.r);
        ft.grp.rotation.y = -a;
      }
    };
  };

  // =========================================================================
  // 3. MARTE — Civilización de Tharsis y Monte Olimpo
  // =========================================================================

  window.PlanetCivilizations["sol-mars"] = function (root, THREE, planet, getHeightAt) {
    const mats = createMarsMaterials(THREE);
    const centerY = safeHeight(getHeightAt, 0, 0);

    // Helper para construir un domo geodésico con jardín hidropónico interior
    function buildHydroponicDome(x, z, radius, terraceHeight) {
      const gy = safeHeight(getHeightAt, x, z);
      const dGroup = new THREE.Group();
      dGroup.position.set(x, gy, z);
      root.add(dGroup);

      // Terraza escalonada de arenisca roja marciana (con cimiento profundo)
      addMesh(dGroup, new THREE.CylinderGeometry(radius * 1.28, radius * 1.42, terraceHeight + 4.0, 12), mats.sandstone, 0, (terraceHeight - 4.0) * 0.5, 0, true, true);
      addMesh(dGroup, new THREE.CylinderGeometry(radius * 1.08, radius * 1.15, 0.6, 16), mats.goldTrim, 0, terraceHeight + 0.25, 0, true, true);

      const floorY = terraceHeight + 0.55;

      // Jardín hidropónico brillante en el interior
      addMesh(dGroup, new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, 0.35, 18), mats.foliage, 0, floorY + 0.15, 0, false, true);
      const plantRng = createRng(Math.floor((x + 50) * 13 + (z + 50) * 31));
      const plantCount = Math.max(6, Math.floor(radius * 2.4));
      for (let p = 0; p < plantCount; p++) {
        const pang = plantRng() * Math.PI * 2;
        const pr = (0.2 + plantRng() * 0.62) * radius;
        const pSize = 0.35 + plantRng() * (radius * 0.16);
        addMesh(
          dGroup,
          new THREE.IcosahedronGeometry(pSize, 1),
          mats.foliage,
          Math.cos(pang) * pr, floorY + pSize * 0.75, Math.sin(pang) * pr,
          true, true
        );
      }
      // Torre de luz hidropónica central
      addMesh(dGroup, new THREE.CylinderGeometry(0.18, 0.28, radius * 0.75, 8), mats.goldTrim, 0, floorY + radius * 0.38, 0, true, false);
      const greenLight = new THREE.PointLight(0x3eff8b, 2.2, radius * 3.5, 1.5);
      greenLight.position.set(0, floorY + radius * 0.55, 0);
      dGroup.add(greenLight);

      // Cúpula geodésica de cristal + armazón reticular
      const glassGeo = new THREE.SphereGeometry(radius, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const glassDome = addMesh(dGroup, glassGeo, mats.domeGlass, 0, floorY, 0, false, true);
      glassDome.renderOrder = 2;

      const frameGeo = new THREE.IcosahedronGeometry(radius * 1.01, 1);
      const wireMat = new THREE.MeshBasicMaterial({ color: 0xd99b43, wireframe: true, transparent: true, opacity: 0.7 });
      const wire = new THREE.Mesh(frameGeo, wireMat);
      wire.position.set(0, floorY, 0);
      // Recortar visualmente manteniendo el armazón centrado en el piso
      wire.scale.set(1, 0.96, 1);
      dGroup.add(wire);

      return { x: x, y: gy + floorY, z: z, radius: radius };
    }

    // --- Gran Terraza Central y Estanque Turquesa ---
    addMesh(root, new THREE.CylinderGeometry(12.5, 14.5, 5.2, 16), mats.sandstone, 0, centerY - 2.1, 0, true, true);
    addMesh(root, new THREE.CylinderGeometry(5.6, 6.2, 0.9, 24), mats.sandstone, 0, centerY + 0.75, 0, true, true);
    addMesh(root, new THREE.CylinderGeometry(4.8, 4.8, 0.35, 24), mats.turquoiseWater, 0, centerY + 1.08, 0, false, true);
    const poolLight = new THREE.PointLight(0x2bf5e6, 2.6, 24, 1.6);
    poolLight.position.set(0, centerY + 2.2, 0);
    root.add(poolLight);

    // --- Domos Geodésicos Aterrazados con Jardines Hidropónicos ---
    const domeSpecs = [
      { x: -11.5, z: -5.5, r: 4.8, h: 2.2 },
      { x: 11.5, z: -5.5, r: 4.8, h: 2.2 },
      { x: -12.5, z: 8.5, r: 3.7, h: 1.6 },
      { x: 12.5, z: 8.5, r: 3.7, h: 1.6 },
      { x: 0, z: 13.5, r: 4.2, h: 1.8 }
    ];
    for (let i = 0; i < domeSpecs.length; i++) {
      const ds = domeSpecs[i];
      buildHydroponicDome(ds.x, ds.z, ds.r, ds.h);
    }

    // --- Obelisco Astronómico Gigante de Basalto Rojo y Oro ---
    const obX = 0;
    const obZ = -14.5;
    const obY = safeHeight(getHeightAt, obX, obZ);
    const obGroup = new THREE.Group();
    obGroup.position.set(obX, obY, obZ);
    root.add(obGroup);

    // Basamento monumental de arenisca y basalto rojo
    addMesh(obGroup, new THREE.BoxGeometry(8.5, 4.5, 8.5), mats.sandstone, 0, 1.0, 0, true, true);
    addMesh(obGroup, new THREE.CylinderGeometry(3.2, 4.2, 2.2, 4), mats.redBasaltGold, 0, 4.2, 0, true, true);
    // Fuste gigante de basalto rojo y oro
    addMesh(obGroup, new THREE.CylinderGeometry(0.95, 2.3, 19.5, 4), mats.redBasaltGold, 0, 14.8, 0, true, true);
    addMesh(obGroup, new THREE.ConeGeometry(1.35, 3.0, 4), mats.goldTrim, 0, 26.0, 0, true, false);

    // Anillos astrolabio dorados en la cúspide
    const astro1 = addMesh(obGroup, new THREE.TorusGeometry(2.8, 0.14, 8, 36), mats.goldTrim, 0, 21.5, 0, true, false);
    astro1.rotation.x = Math.PI * 0.3;
    const astro2 = addMesh(obGroup, new THREE.TorusGeometry(3.4, 0.11, 8, 36), mats.bronze, 0, 21.5, 0, true, false);
    astro2.rotation.y = Math.PI * 0.35;
    astro2.rotation.x = -Math.PI * 0.25;

    const obBeacon = new THREE.PointLight(0xffbe42, 3.2, 44, 1.5);
    obBeacon.position.set(0, 27.6, 0);
    obGroup.add(obBeacon);

    // --- Acueductos / Canales con Agua Brillante Turquesa ---
    function buildAqueduct(startX, startZ, endX, endZ, deckY) {
      const p1 = new THREE.Vector3(startX, deckY, startZ);
      const p2 = new THREE.Vector3(endX, deckY, endZ);
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      const ang = Math.atan2(dir.x, dir.z);

      // Canal de piedra y lámina de agua turquesa brillante
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const trough = addMesh(root, new THREE.BoxGeometry(1.9, 0.75, len), mats.sandstone, mid.x, deckY, mid.z, true, true);
      trough.rotation.y = ang;
      const water = addMesh(root, new THREE.BoxGeometry(1.25, 0.25, len - 0.3), mats.turquoiseWater, mid.x, deckY + 0.34, mid.z, false, true);
      water.rotation.y = ang;

      // Pilares de soporte del acueducto asentados en getHeightAt
      const pillars = Math.max(2, Math.floor(len / 4.5));
      for (let k = 1; k < pillars; k++) {
        const t = k / pillars;
        const px = startX + (endX - startX) * t;
        const pz = startZ + (endZ - startZ) * t;
        const py = safeHeight(getHeightAt, px, pz);
        const h = Math.max(1.5, deckY - py + 1.2);
        addMesh(root, new THREE.BoxGeometry(1.4, h, 1.4), mats.sandstone, px, py + h * 0.5 - 1.0, pz, true, true);
      }
    }

    const aqY = centerY + 3.4;
    buildAqueduct(-22, -16, -4.5, -2.5, aqY);
    buildAqueduct(22, -16, 4.5, -2.5, aqY);

    // --- Estatuas y Pilares de los Colonos Antiguos (Avenida Ceremonial) ---
    for (let s = 0; s < 4; s++) {
      const zPos = 4.0 + s * 4.5;
      for (let side = -1; side <= 1; side += 2) {
        const sx = side * 6.8;
        const sy = safeHeight(getHeightAt, sx, zPos);
        const statGroup = new THREE.Group();
        statGroup.position.set(sx, sy, zPos);
        statGroup.lookAt(0, sy, zPos);
        root.add(statGroup);

        // Pedestal
        addMesh(statGroup, new THREE.BoxGeometry(1.8, 2.2, 1.8), mats.sandstone, 0, 0.6, 0, true, true);

        if (s % 2 === 0) {
          // Estatua estilizada de colono antiguo con antorcha/astrolabio
          addMesh(statGroup, new THREE.CylinderGeometry(0.45, 0.65, 2.4, 8), mats.bronze, 0, 2.9, 0, true, true);
          addMesh(statGroup, new THREE.SphereGeometry(0.42, 10, 10), mats.bronze, 0, 4.4, 0, true, true);
          addMesh(statGroup, new THREE.TorusGeometry(0.55, 0.08, 6, 18), mats.goldTrim, 0, 4.4, 0.35, true, false);
          addMesh(statGroup, new THREE.OctahedronGeometry(0.28, 0), mats.turquoiseWater, 0, 5.2, 0, false, false);
        } else {
          // Pilar estriado conmemorativo
          addMesh(statGroup, new THREE.CylinderGeometry(0.5, 0.62, 4.2, 10), mats.redBasaltGold, 0, 3.8, 0, true, true);
          addMesh(statGroup, new THREE.CylinderGeometry(0.78, 0.55, 0.45, 10), mats.goldTrim, 0, 6.0, 0, true, true);
        }
      }
    }

    // --- Colonia de Cráter: 6 Domos de Titanio Acanalado y 3 Torres Aguja con Balizas (Ref. Imagen 1) ---
    const titaniumMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.78, roughness: 0.32 });
    const amberBayMat = new THREE.MeshStandardMaterial({ color: 0xff8c24, emissive: 0xff6a00, emissiveIntensity: 1.9, roughness: 0.2 });
    const redBeaconMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1111, emissiveIntensity: 2.5, roughness: 0.1 });

    const habitatSpecs = [
      { x: -24, z: -18, r: 5.2 }, { x: 24, z: -18, r: 5.0 },
      { x: -28, z:  4,  r: 4.4 }, { x: 28, z:  4,  r: 4.8 },
      { x: -21, z:  22, r: 5.4 }, { x: 21, z:  22, r: 4.6 }
    ];
    for (let hd = 0; hd < habitatSpecs.length; hd++) {
      const hs = habitatSpecs[hd];
      const hy = safeHeight(getHeightAt, hs.x, hs.z);
      const hg = new THREE.Group();
      hg.position.set(hs.x, hy, hs.z);
      hg.lookAt(0, hy, 0);
      root.add(hg);
      // Cimiento bajo el terreno + cúpula achatada de titanio oscuro
      addMesh(hg, new THREE.CylinderGeometry(hs.r * 1.04, hs.r * 1.12, 2.4, 20), titaniumMat, 0, -0.6, 0, true, true);
      const lowDome = addMesh(hg, new THREE.SphereGeometry(hs.r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), titaniumMat, 0, 0.1, 0, true, true);
      lowDome.scale.set(1, 0.55, 1);
      // Anillo luminoso ámbar inferior + compuerta arqueada hacia la plaza
      const slit = addMesh(hg, new THREE.TorusGeometry(hs.r * 0.96, 0.12, 6, 24), amberBayMat, 0, 0.45, 0, false, false);
      slit.rotation.x = Math.PI * 0.5;
      addMesh(hg, new THREE.BoxGeometry(1.9, 1.6, 1.2), amberBayMat, 0, 0.8, hs.r * 0.88, false, false);
      const bayLight = new THREE.PointLight(0xff7b1a, 1.6, 16, 1.6);
      bayLight.position.set(0, 1.4, hs.r * 1.1);
      hg.add(bayLight);
    }

    const spireSpecs = [
      { x: -30, z: -30, h: 26 },
      { x:  32, z: -28, h: 20 },
      { x:   0, z: -36, h: 17 }
    ];
    const marsBeacons = [];
    for (let sp = 0; sp < spireSpecs.length; sp++) {
      const ss = spireSpecs[sp];
      const sy = safeHeight(getHeightAt, ss.x, ss.z);
      const sg = new THREE.Group();
      sg.position.set(ss.x, sy, ss.z);
      root.add(sg);
      addMesh(sg, new THREE.CylinderGeometry(3.4, 4.6, 3.0, 16), titaniumMat, 0, 0.8, 0, true, true);
      const ringBase = addMesh(sg, new THREE.TorusGeometry(3.6, 0.22, 8, 24), amberBayMat, 0, 2.2, 0, false, false);
      ringBase.rotation.x = Math.PI * 0.5;
      addMesh(sg, new THREE.CylinderGeometry(0.55, 2.2, ss.h, 12), titaniumMat, 0, 2.2 + ss.h * 0.5, 0, true, true);
      addMesh(sg, new THREE.BoxGeometry(0.24, ss.h * 0.85, 0.24), amberBayMat, 0, 2.2 + ss.h * 0.45, 1.2, false, false);
      const bTip = addMesh(sg, new THREE.SphereGeometry(0.42, 10, 10), redBeaconMat, 0, 2.6 + ss.h, 0, false, false);
      marsBeacons.push(bTip);
    }
    const prevMarsUpdate = root.userData.update;
    root.userData.update = function (elapsed, dt) {
      if (prevMarsUpdate) prevMarsUpdate(elapsed, dt);
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 4.0);
      for (let i = 0; i < marsBeacons.length; i++) {
        marsBeacons[i].scale.setScalar(0.85 + pulse * 0.45);
      }
    };
  };
})();

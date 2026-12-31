(function () {
  "use strict";
  // Sgr A* Oceanus: habitantes anfibios nadando en círculo bajo la superficie, con el clip "nadar" desfasado.
  window.PlanetCivilizations = window.PlanetCivilizations || {};
  var CENTRO = { x: 40, z: 40 }, MAR = 26, COLOR_MAR = 0x1f8fa0;
  var NADO = { x: 0, z: 4 }; // círculo de los nadadores: delante del punto de llegada (0, 16), a la vista
  // radio del círculo (m), altura sobre el fondo (m), ángulo inicial, sentido
  var NADADORES = [[3.5, 2.2, 1.2, 1], [6, 3.4, 2.6, -1], [8.5, 2.8, 4.2, 1], [11, 5, 5.4, -1]], VEL = 1.1;

  function ruido(x, z) { return Math.sin(x * 1.7 + Math.sin(z * 0.9) * 1.3) * Math.sin(z * 1.3 + Math.sin(x * 0.7) * 1.1); }

  // arena mate con ondas y cáusticas (red de luz) que se mueven: solo en caras que miran hacia arriba
  function conCausticas(m, uT) {
    m.onBeforeCompile = function (s) {
      s.uniforms.uT = uT;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMar; varying float vArriba;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 pMar = vec4(transformed, 1.0); vec3 nMar = objectNormal;\n#ifdef USE_INSTANCING\npMar = instanceMatrix * pMar; nMar = mat3(instanceMatrix) * nMar;\n#endif\nvMar = (modelMatrix * pMar).xyz; vArriba = clamp(normalize(mat3(modelMatrix) * nMar).y, 0.0, 1.0);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMar; varying float vArriba; uniform float uT;\nfloat capaMar(vec2 p, float t){ p += 0.7 * sin(p.yx * 1.3 + t); p += 0.4 * sin(p.yx * 2.1 - t * 1.3); return pow(1.0 - min(abs(sin(p.x) + sin(p.y * 1.1 + 1.0) * 0.9 + sin((p.x + p.y) * 0.8) * 0.5), 1.0), 5.0); }\nfloat redMar(vec2 p){ return capaMar(p, uT * 0.7) * 0.6 + capaMar(p * 1.37 + 4.0, -uT * 0.6) * 0.6; }")
        .replace("#include <fog_fragment>", "gl_FragColor.rgb += vec3(0.30, 0.48, 0.44) * redMar(vMar.xz * 1.6) * vArriba * 0.75;\n#include <fog_fragment>");
    };
    return m;
  }

  // fondo propio: el terreno genérico del juego brilla como plástico y no se funde con la niebla del mar
  function fondo(root, THREE, hAt, uT) {
    var L = 180, N = 180, g = new THREE.PlaneGeometry(L, L, N, N), i; g.rotateX(-Math.PI / 2); g.translate(CENTRO.x, 0, CENTRO.z);
    var p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), r = ruido(x * 0.12, z * 0.12);
      p.setY(i, hAt(x, z) + 0.05); c.set(0xa8986c).lerp(new THREE.Color(0x66735c), 0.35 + 0.35 * r); col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    var cv = document.createElement("canvas"); cv.width = cv.height = 256; var k = cv.getContext("2d"), im = k.createImageData(256, 256);
    for (i = 0; i < 65536; i++) { // ondas de arena que casan en los bordes
      var u = (i % 256) / 256 * 6.28318, v = Math.floor(i / 256) / 256 * 6.28318, o = Math.sin(v * 9 + Math.sin(u) * 1.6 + Math.sin(u * 3) * 0.4), b = 205 + o * 26 + (Math.random() - 0.5) * 34;
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = 255;
    }
    k.putImageData(im, 0, 0); var tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(L / 3.5, L / 3.5); tex.anisotropy = 4;
    var suelo = new THREE.Mesh(g, conCausticas(new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.05, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.2 }), uT));
    suelo.name = "oceanus_fondo"; suelo.receiveShadow = true; root.add(suelo);

    // rocas medio enterradas y algas: instanciadas, un dibujo cada una
    var gr = new THREE.IcosahedronGeometry(1, 3), q = gr.attributes.position, w = new THREE.Vector3();
    for (i = 0; i < q.count; i++) { w.fromBufferAttribute(q, i); w.multiplyScalar(1 + 0.22 * ruido(w.x * 2.3 + w.y, w.z * 2.3) + 0.08 * ruido(w.x * 6 + w.y * 5, w.z * 6)); q.setXYZ(i, w.x, w.y * 0.75, w.z); }
    gr.computeVertexNormals();
    var suma = {}, nr = gr.attributes.normal, cl = function (j) { return [q.getX(j), q.getY(j), q.getZ(j)].map(function (v) { return Math.round(v * 1000); }).join(); };
    for (i = 0; i < q.count; i++) { w.fromBufferAttribute(nr, i); (suma[cl(i)] = suma[cl(i)] || new THREE.Vector3()).add(w); }
    for (i = 0; i < q.count; i++) { w.copy(suma[cl(i)]).normalize(); nr.setXYZ(i, w.x, w.y, w.z); } // sin caras planas
    var semilla = 7, az = function () { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; }, D = new THREE.Object3D();
    var rocas = new THREE.InstancedMesh(gr, conCausticas(new THREE.MeshStandardMaterial({ color: 0x5d6a66, roughness: 1, envMapIntensity: 0.2 }), uT), 46);
    for (i = 0; i < 46; i++) {
      var a = az() * 6.283, d = 5 + az() * 45, e = 0.4 + az() * az() * 3.2, rx = CENTRO.x + Math.cos(a) * d, rz = CENTRO.z + Math.sin(a) * d;
      D.position.set(rx, hAt(rx, rz) + e * 0.1, rz); D.rotation.set(az() * 0.4, az() * 6.283, az() * 0.4); D.scale.set(e, e * (0.6 + az() * 0.5), e * (0.7 + az() * 0.6)); D.updateMatrix(); rocas.setMatrixAt(i, D.matrix);
    }
    rocas.name = "oceanus_rocas"; rocas.frustumCulled = false; root.add(rocas);
    var ga = new THREE.PlaneGeometry(0.22, 1, 1, 10); ga.translate(0, 0.5, 0); var pa = ga.attributes.position;
    for (i = 0; i < pa.count; i++) pa.setX(i, pa.getX(i) * (1 - 0.8 * Math.pow(pa.getY(i), 2)));
    var ma = new THREE.MeshStandardMaterial({ color: 0x86a84e, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.2 });
    ma.onBeforeCompile = function (s) { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fa = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z; transformed.x += sin(uT * 1.1 + fa + position.y * 3.5) * 0.35 * position.y; transformed.z += cos(uT * 0.8 + fa + position.y * 2.5) * 0.25 * position.y;"); };
    var algas = new THREE.InstancedMesh(ga, ma, 420);
    for (i = 0; i < 420; i++) {
      var m = Math.floor(i / 14), am = m * 2.4, dm = 7 + (m * 7.3) % 34, ax = CENTRO.x + Math.cos(am) * dm + (az() - 0.5) * 2.2, azz = CENTRO.z + Math.sin(am) * dm + (az() - 0.5) * 2.2;
      if (Math.abs(ax - CENTRO.x) < 5 && azz > CENTRO.z + 4) ax += ax < CENTRO.x ? -7 : 7; // deja libre la vista de llegada
      D.position.set(ax, hAt(ax, azz) - 0.05, azz); D.rotation.set(0, az() * 6.283, 0); D.scale.set(1, 1.2 + az() * 3, 1); D.updateMatrix(); algas.setMatrixAt(i, D.matrix);
    }
    algas.name = "oceanus_algas"; algas.frustumCulled = false; root.add(algas);
  }

  // clone(true) deja las copias atadas al esqueleto original (se dibujan todas en el origen): hay que rehacer los huesos
  function clonarConHuesos(THREE, origen) {
    var copia = origen.clone(true), A = [], B = [];
    origen.traverse(function (n) { A.push(n); }); copia.traverse(function (n) { B.push(n); });
    A.forEach(function (n, i) {
      if (!n.isSkinnedMesh) return;
      B[i].bind(new THREE.Skeleton(n.skeleton.bones.map(function (h) { return B[A.indexOf(h)]; }), n.skeleton.boneInverses), n.bindMatrix);
      B[i].frustumCulled = false; // la caja es la de la pose de pie, no la de nado
    });
    return copia;
  }

  window.PlanetCivilizations["sgr-a-oceanus"] = function (root, THREE, planet, getHeightAt) {
    var hAt = function (x, z) { return getHeightAt(x, z) || 0; }, nadadores = [], agua = null, uT = { value: 0 };
    fondo(root, THREE, hAt, uT);

    root.userData.ajustarEscena = function (e) {
      e.scene.fog = new THREE.FogExp2(COLOR_MAR, 0.035);
      e.scene.background = new THREE.Color(COLOR_MAR);
      if (e.skyMesh) e.skyMesh.visible = false;
      if (e.skyStars) e.skyStars.visible = false;
      if (e.sun) { e.sun.intensity = 1.2; e.sun.color.set(0xbfeaf0); }
      if (e.hemi) { e.hemi.color.set(0x7fd0dc); e.hemi.groundColor.set(0x24525a); }
      if (e.surfMesh) e.surfMesh.visible = false;
      // los astros del cielo no llevan niebla: bajo el agua no se ven
      e.worldRoot.traverse(function (o) {
        for (var q = o; q; q = q.parent) if (q === root) return;
        if (!o.material) return;
        if (o.isInstancedMesh) { o.visible = false; return; } // pinos y piedras de tierra
        if (o.material.uniforms && o.material.uniforms.uDeep && o.material.uniforms.uSunCount) { o.visible = false; return; } // franja rosada: plano de agua genérico del juego
        if ([].concat(o.material).some(function (m) { return m.fog === false || m.isShaderMaterial; }) && o.getWorldPosition(new THREE.Vector3()).length() > 60) o.visible = false;
      });
      agua = new THREE.Mesh(new THREE.PlaneGeometry(400, 400, 80, 80), new THREE.MeshStandardMaterial({ color: 0x8fe3ea, emissive: 0x2c9fb0, roughness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      agua.geometry.rotateX(-Math.PI / 2); agua.position.y = MAR; agua.name = "oceanus_agua"; root.add(agua);
    };

    new THREE.GLTFLoader().load("assets/oceanus/habitante_v10.glb", function (gltf) {
      gltf.scene.traverse(function (o) {
        if (o.isMesh && o.material.name === "piel" && o.material.map) o.material.color.setRGB(1.0, 1.35, 1.4); // el agua le quita luz: sin esto queda casi negro
        if (o.isMesh && o.material.name === "Aleta") { o.material.transparent = false; o.material.alphaTest = 0; o.material.side = THREE.DoubleSide; o.material.depthWrite = true; }
      });
      var clip = THREE.AnimationClip.findByName(gltf.animations, "nadar") || gltf.animations[0];
      NADADORES.forEach(function (n, i) {
        var h = clonarConHuesos(THREE, gltf.scene), mixer = new THREE.AnimationMixer(h), act = mixer.clipAction(clip);
        h.name = "habitante_" + i; act.time = i / NADADORES.length * clip.duration; act.play(); root.add(h);
        nadadores.push({ obj: h, mixer: mixer, r: n[0], alto: n[1], a: n[2], s: n[3] });
      });
      root.userData.update(0, 0);
      console.log("oceanus: habitantes", nadadores.map(function (n) { return n.obj.position.toArray().map(Math.round); }));
    }, undefined, function (err) { console.error("oceanus: no se cargó el habitante", err); });

    root.userData.update = function (t, dt) {
      uT.value = t;
      nadadores.forEach(function (n) {
        n.a += n.s * VEL / n.r * (dt || 0);
        var x = NADO.x + Math.cos(n.a) * n.r, z = NADO.z + Math.sin(n.a) * n.r;
        n.obj.position.set(x, hAt(x, z) + n.alto + Math.sin(t * 0.7 + n.r) * 0.25, z);
        n.obj.rotation.y = Math.atan2(-Math.sin(n.a) * n.s, Math.cos(n.a) * n.s); // nadan hacia +Z del modelo
        n.mixer.update(dt || 0);
      });
      if (agua) {
        var p = agua.geometry.attributes.position;
        for (var i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.11 + t * 1.3) * 0.35 + Math.cos(p.getZ(i) * 0.13 + t * 0.9) * 0.3);
        p.needsUpdate = true; agua.geometry.computeVertexNormals();
      }
    };
  };
})();

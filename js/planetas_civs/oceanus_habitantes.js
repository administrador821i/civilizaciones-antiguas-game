(function () {
  "use strict";
  // Sgr A* Oceanus: habitantes anfibios nadando bajo la superficie (clip "nadar" desfasado).
  window.PlanetCivilizations = window.PlanetCivilizations || {};

  function build(root, THREE, planet, getHeightAt) {
    if (!THREE || !THREE.GLTFLoader) { console.warn("oceanus: falta GLTFLoader"); return; }
    var hAt = function (x, z) { return typeof getHeightAt === "function" ? (getHeightAt(x, z) || 0) : 0; };
    var mixers = [];
    var clock = 0;

    // Ajuste de escena: niebla, cielo fuera, sol y luz de mar, arena como fondo
    root.userData.ajustarEscena = function (e) {
      if (e.scene) {
        e.scene.fog = new THREE.FogExp2(0x1f8fa0, 0.035);
        e.scene.background = new THREE.Color(0x1f8fa0);
      }
      if (e.skyMesh) e.skyMesh.visible = false;
      if (e.skyStars) e.skyStars.visible = false;
      if (e.sun) { e.sun.intensity = 1.2; if (e.sun.color) e.sun.color.set(0xbfeaf0); }
      if (e.hemi) { if (e.hemi.color) e.hemi.color.set(0x7fd0dc); if (e.hemi.groundColor) e.hemi.groundColor.set(0x24525a); }
      if (e.surfMesh && e.surfMesh.material && e.surfMesh.material.color) e.surfMesh.material.color.set(0xb9b08a);
      // agua: una superficie a y = 26, visible desde debajo
      var agua = new THREE.Mesh(new THREE.PlaneGeometry(400, 400),
        new THREE.MeshBasicMaterial({ color: 0x1f8fa0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      agua.rotation.x = -Math.PI / 2; agua.position.y = 26; agua.name = "oceanus_agua";
      if (e.worldRoot) e.worldRoot.add(agua);
    };

    // Habitantes delante de la posición inicial de prueba=pie
    var loader = new THREE.GLTFLoader();
    loader.load("assets/oceanus/habitante_v10.glb", function (gltf) {
      var dists = [4, 7, 11, 16];
      dists.forEach(function (d, i) {
        var h = gltf.scene.clone(true);
        var x = [-7, -3, 3, 7][i];
        var z = -d - 4;
        h.position.set(x, hAt(x, z) + 2.5, z);
        h.rotation.y = i % 2 ? Math.PI * 0.15 : -Math.PI * 0.15;
        root.add(h);
        if (gltf.animations && gltf.animations.length) {
          var mixer = new THREE.AnimationMixer(h);
          var clip = THREE.AnimationClip.findByName(gltf.animations, "nadar") || gltf.animations[0];
          var act = mixer.clipAction(clip);
          act.time = i * 0.5;
          act.play();
          mixers.push(mixer);
        }
      });
    }, undefined, function (err) { console.error("oceanus: no se cargó el GLB", err); });

    root.userData.update = function (elapsed, dt) {
      clock += dt || 0;
      for (var i = 0; i < mixers.length; i++) mixers[i].update(dt || 0);
    };
  }

  window.PlanetCivilizations["sgr-a-oceanus"] = build;
})();

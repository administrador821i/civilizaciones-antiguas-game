import * as THREE from 'three';

const MAX_CIUDADES = 16;

export function latLonAUV(lat, lon) {
  const u = (lon + 180.0) / 360.0;
  const v = (lat + 90.0) / 180.0;
  return new THREE.Vector2(u, v);
}

export function configurarShaderTierraEvolutiva(modeloTierra, direccionSol = new THREE.Vector3(1, 0.2, 0.4)) {
  const uniformesCompartidos = {
    uSunDir: { value: direccionSol.clone().normalize() },
    uTiempo: { value: 0.0 },
    uEraGlobal: { value: 1.0 },
    uCiudades: {
      value: Array.from({ length: MAX_CIUDADES }, () => new THREE.Vector4(-10, -10, 0, 0))
    }
  };

  if (!modeloTierra) {
    return { actualizar() {} };
  }

  modeloTierra.traverse((nodo) => {
    if (!nodo.isMesh || !nodo.material || nodo.material.transparent) return; // sin nubes

    if (nodo.material.normalMap) {
      nodo.material.normalScale.set(1.45, -1.45); // V de glTF va hacia abajo
    }

    nodo.material.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = uniformesCompartidos.uSunDir;
      shader.uniforms.uTiempo = uniformesCompartidos.uTiempo;
      shader.uniforms.uEraGlobal = uniformesCompartidos.uEraGlobal;
      shader.uniforms.uCiudades = uniformesCompartidos.uCiudades;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vNormalMundoTierra;
           varying vec2 vUvTierra;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vNormalMundoTierra = normalize(mat3(modelMatrix) * normal);
           vUvTierra = vec2(uv.x, 1.0 - uv.y); // glTF mide V desde el norte`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uSunDir;
           uniform float uTiempo;
           uniform float uEraGlobal;
           uniform vec4 uCiudades[${MAX_CIUDADES}];
           varying vec3 vNormalMundoTierra;
           varying vec2 vUvTierra;

           float ruidoParpadeo(vec2 p) {
             return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
           }`
        )
        .replace(
          '#include <dithering_fragment>',
          `
           float dotSol = dot(normalize(vNormalMundoTierra), normalize(uSunDir));
           float mascaraNoche = 1.0 - smoothstep(-0.18, 0.14, dotSol);

           vec3 acumulacionLuces = vec3(0.0);

           for (int i = 0; i < ${MAX_CIUDADES}; i++) {
             vec4 ciudad = uCiudades[i];
             if (ciudad.w <= 0.0) continue;

             vec2 delta = vUvTierra - ciudad.xy;
             delta.x *= 2.0;
             float dist = length(delta);

             if (dist < ciudad.z) {
               float nucleo = smoothstep(ciudad.z, 0.0, dist);
               float angulo = atan(delta.y, delta.x);
               float rayos = 0.65 + 0.35 * sin(angulo * (4.0 + ciudad.w * 2.0) + dist * 180.0);
               vec2 malla = vUvTierra * vec2(4000.0, 2000.0);
               float chispa = ruidoParpadeo(floor(malla) + float(i));
               float punto = smoothstep(0.5, 0.05, length(fract(malla) - 0.5)); // farol redondo
               float parpadeo = 0.82 + 0.18 * sin(uTiempo * 5.0 + chispa * 6.28);

               vec3 colorAntorcha = vec3(1.0, 0.42, 0.12);
               vec3 colorTemplo = vec3(1.0, 0.82, 0.38);
               vec3 tono = mix(colorAntorcha, colorTemplo, clamp((ciudad.w - 1.0) / 3.0, 0.0, 1.0));

               float densidad = smoothstep(0.32, 0.88, chispa * rayos + nucleo * 0.55);
               acumulacionLuces += tono * nucleo * densidad * punto * parpadeo * (0.45 + ciudad.w * 0.35);
             }
           }

           gl_FragColor.rgb += acumulacionLuces * mascaraNoche;
           #include <dithering_fragment>
          `
        );
    };

    nodo.material.needsUpdate = true;
  });

  return {
    actualizar(deltaSeg, posSolMundo, posTierraMundo, asentamientos) {
      uniformesCompartidos.uTiempo.value += deltaSeg;
      if (posSolMundo && posTierraMundo) {
        uniformesCompartidos.uSunDir.value.copy(posSolMundo).sub(posTierraMundo).normalize();
      }

      let sumaEras = 0;
      for (let i = 0; i < MAX_CIUDADES; i++) {
        const civ = asentamientos[i];
        if (!civ) {
          uniformesCompartidos.uCiudades.value[i].set(-10, -10, 0, 0);
          continue;
        }
        const uv = latLonAUV(civ.lat, civ.lon);
        const era = civ.era || 1;
        const radioUV = 0.012 + era * 0.0075;
        uniformesCompartidos.uCiudades.value[i].set(uv.x, uv.y, radioUV, era);
        sumaEras += era;
      }

      if (asentamientos.length > 0) {
        uniformesCompartidos.uEraGlobal.value = sumaEras / asentamientos.length;
      }
    }
  };
}

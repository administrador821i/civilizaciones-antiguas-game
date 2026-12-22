# Verificación Visual: Gran Esfinge de Guiza (GLB + LOD)

Reemplazo exclusivo de la Gran Esfinge de Guiza en `Tierra Civilizaciones Antiguas 3D` mediante modelos GLB esculpidos en Blender 5.3 y cargados con `THREE.GLTFLoader` + `THREE.LOD` (sin tocar árboles, cascadas, otros planetas ni el repositorio Git).

````carousel
![Vista frontal / 3/4 de la Gran Esfinge (LOD0)](C:/Users/brando/.gemini/antigravity/brain/4016ecb0-da63-4eed-9a81-9ad1d111919d/sphinx_verify/01_esfinge_frontal_3_4.png)
<!-- slide -->
![Perfil lateral de la Esfinge frente a las pirámides de Guiza (LOD0)](C:/Users/brando/.gemini/antigravity/brain/4016ecb0-da63-4eed-9a81-9ad1d111919d/sphinx_verify/02_esfinge_perfil_piramides.png)
<!-- slide -->
![Vista lejana a >52 m con LOD1 activo](C:/Users/brando/.gemini/antigravity/brain/4016ecb0-da63-4eed-9a81-9ad1d111919d/sphinx_verify/03_esfinge_lejos_lod1.png)
````

## Lista visual de aceptación (verificada en WebGL)

| Criterio | Estado | Verificación |
| :--- | :---: | :--- |
| **Silueta** | ✅ | De lado se lee el cuerpo de león recostado, patas delanteras extendidas y Estela del Sueño; de frente, rostro humano erosionado sin nariz con tocado *nemes* a rayas y solapas. Cero cajas. |
| **Textura** | ✅ | Piedra caliza estratificada de Guiza (albedo + normal + roughness empacados en el GLB) con capas horizontales, fisuras de erosión y base semienterrada en arena. |
| **Ubicación y escala** | ✅ | En `(22, 0, 12)` frente a las pirámides de Guiza, mirando al este (`+X`), semienterrada (`8.1 m` de altura frente a `41 m` de la Gran Pirámide). |
| **Luz** | ✅ | Luz dorada de atardecer coherente con toda la meseta de Guiza y sombras suaves (`PCFShadowMap`). |
| **Detalle de lejos (LOD)** | ✅ | `Esfinge_LOD` cambia de `Esfinge_LOD0` (`0–42 m`, `3,276` polígonos) a `Esfinge_LOD1` (`>42 m`, `active_lod: 1` verificado) sin parpadeos ni cambios bruscos de silueta. |

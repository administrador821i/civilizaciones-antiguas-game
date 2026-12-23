/* ===== HISTORIA: CRÓNICAS DEL PRIMER HORIZONTE ===== */
(function(){
  "use strict";

  var API = window.GameAPI;
  if (!API) {
    console.warn("[historia.js] window.GameAPI no disponible.");
    return;
  }
  var THREE = API.THREE;

  /* ==================== CONSTANTES Y PERSISTENCIA ==================== */
  var SAVE_KEY = "cronicas_primer_horizonte_v1";

  var DEFAULT_STATE = {
    started: false,
    mode: "free", // "campaign" | "free"
    prologueSeen: false,
    act: 1, // 1: Atlántida, 2: Egipto, 3: Machu Picchu, 4: Completado
    step: "atl_talk_timaeo",
    // Pasos de campaña:
    // Acto I:  atl_talk_timaeo -> atl_braziers -> atl_relic -> atl_talk_clito
    // Acto II: egy_talk_imhotep -> egy_sphinx_puzzle -> egy_relic -> egy_talk_neferet
    // Acto III: inc_talk_amaru -> inc_collect_items -> inc_intihuatana -> victory
    atlBraziers: { b1: false, b2: false, b3: false },
    egySphinxSolved: false,
    incQuipuFound: false,
    incIntiFound: false,
    incSolsticeSolved: false,
    relics: { atlantis: false, egypt: false, inca: false },
    inscriptions: { atl_tablet: false, egy_papyrus: false, inc_chronicle: false },
    echoes: {}, // { babylon: true, rome: true, ... }
    npcsMet: {},
    victoryShown: false,
    playTimeSec: 0
  };

  function cloneDefault(){
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  var state = loadState();

  function loadState(){
    var base = cloneDefault();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object"){
        for (var k in parsed){
          if (Object.prototype.hasOwnProperty.call(base, k)){
            if (typeof base[k] === "object" && base[k] !== null && !Array.isArray(base[k])){
              base[k] = Object.assign({}, base[k], parsed[k] || {});
            } else {
              base[k] = parsed[k];
            }
          }
        }
      }
    } catch (e) {
      console.warn("[historia.js] No se pudo leer localStorage:", e);
    }
    return base;
  }

  function saveState(){
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("[historia.js] No se pudo guardar en localStorage:", e);
    }
  }

  function playStorySFX(type){
    var map = {
      relic: "relic",
      complete: "relic",
      puzzle: "relic",
      brazier: "fire",
      dialogue: "interact",
      click: "click"
    };
    var sfxName = map[type] || "interact";
    try {
      window.dispatchEvent(new CustomEvent("game:sfx", { detail: { name: sfxName, type: type } }));
      if (window.GameConfig && typeof window.GameConfig.playSfx === "function"){
        window.GameConfig.playSfx(sfxName);
      }
    } catch (e) {}
  }

  /* ==================== DATOS NARRATIVOS ==================== */
  var RELIC_INFO = {
    atlantis: {
      id: "atlantis",
      name: "Astrolabio de Oricalco",
      civ: "La Atlántida · 9600 a.C.",
      icon: "🔱",
      desc: "Esfera armilar forjada en oricalco puro. Sus anillos concéntricos miden las resonancias geomagnéticas del Atlántico y marcan el meridiano que conduce hacia el Nilo."
    },
    egypt: {
      id: "egypt",
      name: "Piramidión de Electro",
      civ: "Guiza · Antiguo Egipto · 2560 a.C.",
      icon: "🏺",
      desc: "Réplica ritual en oro y plata de la cúspide de Keops. Al recibir la luz del solsticio proyecta las coordenadas estelares de las montañas andinas."
    },
    inca: {
      id: "inca",
      name: "Disco Solar de Inti",
      civ: "Machu Picchu · Imperio Inca · 1470 d.C.",
      icon: "☀️",
      desc: "Plancha ceremonial de oro batido del Torreón del Sol. Acoplado al Intihuatana, ancla el ciclo solar y sella el Primer Horizonte."
    }
  };

  var INSCRIPTION_INFO = {
    atl_tablet: {
      id: "atl_tablet",
      name: "Tablilla de Critias",
      civ: "La Atlántida",
      icon: "📜",
      desc: "«Diez reyes juraron ante la columna de oricalco custodiar la memoria del mundo antes de que las aguas cubrieran las torres.»"
    },
    egy_papyrus: {
      id: "egy_papyrus",
      name: "Papiro de Orión",
      civ: "Antiguo Egipto",
      icon: "📜",
      desc: "«Como es arriba en el cinturón de Sah, así se trazaron las tres grandes pirámides en la meseta blanca de Guiza.»"
    },
    inc_chronicle: {
      id: "inc_chronicle",
      name: "Crónica de Pachacútec",
      civ: "Machu Picchu",
      icon: "📜",
      desc: "«Quien amarra al Sol en la piedra sagrada preserva la armonía entre las cuatro regiones del Tahuantinsuyo y las tierras más allá del mar.»"
    }
  };

  var ECHO_CIVS = {
    babylon: {
      echoName: "Sello de Marduk",
      icon: "🦁",
      npcName: "Nabu-apla, Astrónomo Real",
      npcRole: "Observador del Zigurat Etemenanki",
      npcPos: { x: 4.5, z: 54 },
      echoPos: { x: 0, z: 22 },
      tunic: 0x2563eb,
      dialogue: [
        "¡Saludos, viajera del tiempo! Desde la cima del Etemenanki observamos un destello que cruza el cielo desde el Atlántico hasta los Andes.",
        "Nuestras tablillas de arcilla lo llaman el Primer Horizonte. He dejado el Sello de Marduk en la Vía Procesional; tómalo para tu códice."
      ],
      lore: "Los astrónomos babilonios registraron un eclipse imposible que coincidía con la caída de una isla occidental milenios antes de Nabucodonosor II."
    },
    rome: {
      echoName: "Águila de la Vía Sacra",
      icon: "🏛️",
      npcName: "Marco Vitruvio",
      npcRole: "Arquitecto Imperial",
      npcPos: { x: 4.5, z: 52 },
      echoPos: { x: 0, z: -32 },
      tunic: 0x9e1c24,
      dialogue: [
        "Salve, crononauta. Incluso en el siglo de Trajano hallamos proporciones en nuestros templos que provienen de constructores mucho más antiguos.",
        "En la arena del Coliseo resuena un eco de aquella red primordial. Busca el Águila de la Vía Sacra en el centro de la arena."
      ],
      lore: "En los archivos secretos del Foro se conservaban planos de anillos concéntricos y calzadas solares que inspiraron a los ingenieros de Roma."
    },
    athens: {
      echoName: "Búho de Atenea",
      icon: "🦉",
      npcName: "Clinias de Atenas",
      npcRole: "Discípulo de la Academia",
      npcPos: { x: 3.5, z: 54 },
      echoPos: { x: 10, z: 6 },
      tunic: 0x1e88b8,
      dialogue: [
        "¿Vienes tras las huellas de los diálogos de Solón? En Egipto le contaron a nuestro sabio la verdad sobre la metrópolis más allá de las Columnas de Hércules.",
        "Frente al Partenón brilló esta mañana el Búho de Atenea. Recógelo antes de que los agentes del Eclipse borren su rastro."
      ],
      lore: "Los sacerdotes de Sais revelaron a Solón que Atenas y La Atlántida compartieron un mismo origen astronómico hace nueve mil años."
    },
    tenochtitlan: {
      echoName: "Piedra del Quinto Sol",
      icon: "🦅",
      npcName: "Tlacaelel, Sabio Mexica",
      npcRole: "Guardián del Calmécac",
      npcPos: { x: 4.5, z: 60 },
      echoPos: { x: 0, z: 26 },
      tunic: 0x16a34a,
      dialogue: [
        "Bienvenida a la isla blanca sobre Texcoco. Nuestros códices hablan de cuatro soles anteriores que cayeron por agua, viento, fuego y tierra.",
        "Junto al templo circular de Ehécatl reposa un fragmento del Quinto Sol. Llévalo contigo: pertenece al mismo entramado que protege el mundo."
      ],
      lore: "La cosmogonía mexica conecta el ciclo de los Soles con los cataclismos que hundieron antiguas ciudades insulares."
    },
    chichen: {
      echoName: "Jade de Kukulkán",
      icon: "🐍",
      npcName: "Ah Kin, Sacerdote del Caracol",
      npcRole: "Astrónomo Maya",
      npcPos: { x: 4.5, z: 38 },
      echoPos: { x: 0, z: 10 },
      tunic: 0x2b8a57,
      dialogue: [
        "En cada equinoccio la serpiente de luz desciende por los escalones de El Castillo, marcando el pulso del cosmos.",
        "Al pie de la gran pirámide hallarás el Jade de Kukulkán: su resonancia coincide con la del Intihuatana andino."
      ],
      lore: "Los ciclos de Venus calculados en El Caracol se sincronizan con la orientación de la Gran Pirámide de Guiza."
    },
    angkor: {
      echoName: "Loto del Monte Meru",
      icon: "🪷",
      npcName: "Divakara, Maestro Jemer",
      npcRole: "Arquitecto de Angkor Wat",
      npcPos: { x: 4.5, z: 66 },
      echoPos: { x: 0, z: 12 },
      tunic: 0xd97706,
      dialogue: [
        "Angkor Wat refleja en el agua la constelación del Dragón tal como lucía hace diez milenios, en la era de la isla perdida.",
        "Cruza la calzada de las Nagas y toma el Loto del Monte Meru frente a las cinco torres."
      ],
      lore: "El diseño hidráulico y astronómico de Angkor conserva ecos de una memoria cartográfica mucho anterior al siglo XII."
    },
    changan: {
      echoName: "Espejo de Jade Tang",
      icon: "🏮",
      npcName: "Li Jing, Cronista Imperial",
      npcRole: "Archivero del Palacio Daming",
      npcPos: { x: 4.5, z: 50 },
      echoPos: { x: 0, z: 12 },
      tunic: 0xb72c22,
      dialogue: [
        "Por la Ruta de la Seda llegan rumores de sombras que roban mapas estelares de bibliotecas antiguas.",
        "Frente al Gran Salón Hanyuan dejé el Espejo de Jade Tang. Su brillo revela los meridianos ocultos del planeta."
      ],
      lore: "En los mapas estelares de Chang'an figuran constelaciones del hemisferio sur y rutas marítimas anteriores a las dinastías clásicas."
    },
    petra: {
      echoName: "Ánfora del Paradeisos",
      icon: "🏜️",
      npcName: "Malichus, Ingeniero Nabateo",
      npcRole: "Maestro del Agua de Petra",
      npcPos: { x: 4.5, z: 52 },
      echoPos: { x: 0, z: -4 },
      tunic: 0xc25434,
      dialogue: [
        "El agua en el desierto es un milagro de la geometría, viajera. Nuestros canales siguen principios heredados de los antiguos navegantes.",
        "Frente a El Tesoro encontrarás el Ánfora del Paradeisos; incorpórala a tu registro del Primer Horizonte."
      ],
      lore: "La ingeniería hidráulica nabatea guarda sorprendentes paralelos con los manantiales canalizados de la acrópolis atlante."
    }
  };

  var CHARACTER_BIOS = [
    { id: "elena", name: "Elena Valdés", role: "Protagonista · Arqueoastrónoma", icon: "🧭",
      bio: "Investigadora del Archivo del Meridiano. Equipada con el visor crono-espacial, recorre las civilizaciones en su apogeo para restaurar los Tres Sellos del Primer Horizonte." },
    { id: "vesper", name: "Vesper, Arconte del Eclipse", role: "Antagonista · Orden del Eclipse", icon: "🌑",
      bio: "Figura enigmática que opera entre eras. Cree que la humanidad solo avanzará si se rompe su vínculo con la memoria del pasado, buscando apagar los sellos solares." },
    { id: "timaeo", name: "Timaeo de los Anillos", role: "Guardián · La Atlántida", icon: "🔱",
      bio: "Custodio de las puertas de oricalco y los canales concéntricos. Detectó el primer sabotaje de la Orden del Eclipse." },
    { id: "clito", name: "Clito, Suma Sacerdotisa", role: "Templo de Poseidón · La Atlántida", icon: "✨",
      bio: "Heredera del linaje sagrado de la Acrópolis. Conoce la alineación que une la isla atlante con la meseta de Guiza." },
    { id: "imhotep", name: "Imhotep el Joven", role: "Escriba Real · Guiza", icon: "🏺",
      bio: "Maestro constructor de la IV Dinastía, guardián de los planos secretos de la Gran Pirámide y de la Estela del Sueño." },
    { id: "neferet", name: "Neferet", role: "Sacerdotisa de Hathor · Guiza", icon: "🌞",
      bio: "Intérprete de los textos estelares en la Sala Hipóstila. Traduce las coordenadas del Piramidión hacia el sur de América." },
    { id: "amaru", name: "Amaru, Gran Amauta", role: "Observador Solar · Machu Picchu", icon: "🦙",
      bio: "Sabio de la corte de Pachacútec encargado de custodiar el Intihuatana y el equilibrio del solsticio andino." }
  ];

  /* ==================== INYECCIÓN DE ESTILOS CSS ==================== */
  var stylesInjected = false;
  function injectStyles(){
    if (stylesInjected) return;
    stylesInjected = true;
    var css = [
      /* ===== HISTORIA: ESTILOS UI ===== */
      "#story-title-screen{",
      "  position:fixed; inset:0; z-index:75; display:flex; align-items:center; justify-content:center; padding:20px;",
      "  background:radial-gradient(ellipse at 50% 35%, rgba(16,28,52,.82), rgba(4,7,14,.95) 75%);",
      "  backdrop-filter:blur(10px); transition:opacity .45s ease;",
      "}",
      "#story-title-screen.hidden{ opacity:0; pointer-events:none; visibility:hidden; }",
      ".st-title-card{",
      "  width:min(740px, 100%); max-height:92vh; overflow-y:auto; background:linear-gradient(160deg, rgba(18,24,36,.95), rgba(10,14,22,.96));",
      "  border:1px solid rgba(244,196,84,.42); border-radius:22px; padding:26px 30px; text-align:center;",
      "  box-shadow:0 24px 70px rgba(0,0,0,.78), 0 0 40px rgba(244,196,84,.12);",
      "}",
      ".st-kicker{ font-family:'IBM Plex Mono', monospace; font-size:11px; letter-spacing:.2em; text-transform:uppercase; color:#5eead4; margin-bottom:10px; }",
      ".st-title-card h1{ margin:0 0 10px; font-size:clamp(26px, 4.2vw, 38px); line-height:1.1; background:linear-gradient(135deg,#fff,#f4c454 65%,#ff9e44); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }",
      ".st-sub{ margin:0 auto 18px; max-width:580px; font-size:13.5px; line-height:1.58; color:#cbd5e1; }",
      ".st-acts-preview{ display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:9px; margin-bottom:20px; text-align:left; }",
      ".st-act-pill{ background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.1); border-radius:12px; padding:9px 11px; }",
      ".st-act-pill.cosmos{ border-color:rgba(94,234,212,.38); background:rgba(14,165,233,.08); }",
      ".st-act-pill b{ display:block; font-size:11.5px; color:#f4c454; margin-bottom:2px; }",
      ".st-act-pill.cosmos b{ color:#5eead4; }",
      ".st-act-pill span{ font-size:11px; color:#9aa0a6; }",
      ".st-btn-row{ display:flex; flex-direction:column; gap:9px; max-width:380px; margin:0 auto; }",
      ".st-btn{ border:1px solid rgba(255,255,255,.15); border-radius:12px; padding:13px 18px; font-size:14px; font-weight:700; color:#fff; background:rgba(255,255,255,.07); transition:all .16s ease; display:flex; align-items:center; justify-content:center; gap:8px; }",
      ".st-btn:hover{ transform:translateY(-1px); border-color:#8ab4f8; background:rgba(138,180,248,.16); }",
      ".st-btn.primary{ background:linear-gradient(135deg,#d99a1e,#f4c454); color:#1a1200; border-color:#ffe082; box-shadow:0 8px 24px rgba(244,196,84,.32); }",
      ".st-btn.primary:hover{ filter:brightness(1.08); }",
      ".st-btn.secondary{ background:linear-gradient(135deg,#1a73e8,#2b86f8); border-color:#8ab4f8; }",
      ".st-btn:disabled{ opacity:.4; cursor:not-allowed; transform:none; }",

      /* HUD de Misión Activa (debajo del minimapa, derecha) */
      "#story-hud{",
      "  position:fixed; top:214px; right:14px; z-index:19; width:264px; max-width:calc(100vw - 28px);",
      "  background:rgba(14,18,26,.88); border:1px solid rgba(244,196,84,.38); border-radius:14px;",
      "  padding:11px 13px; backdrop-filter:blur(14px); box-shadow:0 10px 28px rgba(0,0,0,.5);",
      "  pointer-events:auto; display:none; color:#e8eaed;",
      "}",
      "body.in-city #story-hud{ display:block; }",
      "#story-hud.collapsed .st-hud-body{ display:none; }",
      ".st-hud-head{ display:flex; align-items:center; justify-content:space-between; gap:6px; }",
      ".st-hud-act{ font-family:'IBM Plex Mono', monospace; font-size:10px; letter-spacing:.1em; color:#f4c454; text-transform:uppercase; font-weight:700; }",
      ".st-hud-tools{ display:flex; gap:4px; }",
      ".st-mini-btn{ background:rgba(255,255,255,.08); border:1px solid rgba(255,255,255,.14); color:#e8eaed; border-radius:7px; padding:3px 7px; font-size:11px; font-weight:600; }",
      ".st-mini-btn:hover{ border-color:#f4c454; color:#f4c454; }",
      ".st-hud-title{ font-size:13.5px; font-weight:800; margin:5px 0 6px; line-height:1.2; }",
      ".st-hud-obj{ font-size:12px; line-height:1.45; color:#d2d6dc; background:rgba(255,255,255,.04); border-left:3px solid #5eead4; padding:6px 8px; border-radius:6px; margin-bottom:8px; }",
      ".st-hud-tracker{ display:flex; align-items:center; justify-content:space-between; gap:8px; font-family:'IBM Plex Mono', monospace; font-size:11px; color:#5eead4; background:rgba(94,234,212,.08); border:1px solid rgba(94,234,212,.25); border-radius:8px; padding:5px 8px; margin-bottom:8px; }",
      ".st-arrow{ display:inline-block; font-size:14px; font-weight:800; transition:transform .1s linear; }",
      ".st-hud-stats{ display:flex; justify-content:space-between; font-family:'IBM Plex Mono', monospace; font-size:10.5px; color:#9aa0a6; border-top:1px solid rgba(255,255,255,.08); padding-top:6px; }",
      ".st-hud-stats b{ color:#f4c454; }",
      ".st-hud-cta{ margin-top:7px; width:100%; background:linear-gradient(135deg,#d99a1e,#f4c454); color:#1a1200; border:none; border-radius:8px; padding:7px 10px; font-size:11.5px; font-weight:800; }",

      /* Botón de Campaña en vista Globo */
      "#story-globe-pill{",
      "  position:fixed; top:14px; left:50%; transform:translateX(-50%); z-index:13; pointer-events:auto;",
      "  background:rgba(16,20,28,.9); border:1px solid rgba(244,196,84,.5); border-radius:999px;",
      "  padding:6px 14px; display:flex; align-items:center; gap:10px; backdrop-filter:blur(12px);",
      "  box-shadow:0 8px 24px rgba(0,0,0,.5); font-size:12px; color:#e8eaed;",
      "}",
      "body.in-city #story-globe-pill{ display:none; }",
      "#story-globe-pill b{ color:#f4c454; }",
      "#story-globe-pill button{ background:rgba(244,196,84,.18); border:1px solid rgba(244,196,84,.55); color:#f4c454; border-radius:999px; padding:4px 10px; font-size:11px; font-weight:700; }",
      "#story-globe-pill button:hover{ background:#f4c454; color:#1a1200; }",

      /* Prompt de interacción de Historia */
      "#story-prompt{",
      "  position:fixed; left:50%; bottom:166px; transform:translateX(-50%); z-index:22;",
      "  background:rgba(12,18,28,.94); border:1.5px solid #5eead4; border-radius:12px;",
      "  padding:9px 15px; font-size:13px; font-weight:700; color:#fff;",
      "  box-shadow:0 8px 28px rgba(0,0,0,.6), 0 0 18px rgba(94,234,212,.22); backdrop-filter:blur(12px);",
      "  display:none; align-items:center; gap:10px; pointer-events:auto;",
      "}",
      "#story-prompt.show{ display:flex; }",
      "#story-prompt kbd{ background:#5eead4; color:#04201c; font-family:'IBM Plex Mono', monospace; font-weight:800; padding:2px 8px; border-radius:6px; font-size:12px; }",

      /* Cuadro de Diálogo con Retrato */
      "#story-dialogue{",
      "  position:fixed; left:50%; bottom:26px; transform:translateX(-50%); z-index:62;",
      "  width:min(650px, calc(100vw - 28px)); background:rgba(14,18,26,.96);",
      "  border:1.5px solid rgba(244,196,84,.65); border-radius:18px; padding:18px 20px;",
      "  box-shadow:0 20px 56px rgba(0,0,0,.75); backdrop-filter:blur(18px);",
      "  display:none; pointer-events:auto;",
      "}",
      "#story-dialogue.show{ display:block; animation:stFadeUp .22s ease; }",
      "@keyframes stFadeUp{ from{ opacity:0; transform:translate(-50%, 14px); } to{ opacity:1; transform:translate(-50%, 0); } }",
      ".st-dlg-row{ display:flex; gap:16px; align-items:flex-start; }",
      ".st-portrait{",
      "  width:68px; height:68px; border-radius:16px; flex:none; display:grid; place-items:center;",
      "  font-size:32px; background:radial-gradient(circle at 30% 30%, rgba(244,196,84,.32), rgba(26,115,232,.2));",
      "  border:2px solid rgba(244,196,84,.7); box-shadow:0 0 18px rgba(244,196,84,.2);",
      "}",
      ".st-dlg-content{ flex:1; min-width:0; }",
      ".st-dlg-role{ font-family:'IBM Plex Mono', monospace; font-size:10px; letter-spacing:.1em; text-transform:uppercase; color:#5eead4; }",
      ".st-dlg-name{ margin:2px 0 6px; font-size:17px; font-weight:800; color:#f4c454; }",
      ".st-dlg-text{ margin:0; font-size:13.8px; line-height:1.6; color:#e8eaed; }",
      ".st-dlg-actions{ margin-top:14px; display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; }",
      ".st-dlg-btn{ background:rgba(255,255,255,.08); border:1px solid rgba(255,255,255,.18); color:#fff; border-radius:10px; padding:8px 14px; font-size:12.5px; font-weight:700; }",
      ".st-dlg-btn:hover{ border-color:#f4c454; background:rgba(244,196,84,.16); }",
      ".st-dlg-btn.primary{ background:linear-gradient(135deg,#d99a1e,#f4c454); color:#1a1200; border-color:#ffe082; }",

      /* Modales de Prólogo, Puzzle, Diario y Victoria */
      ".st-overlay{",
      "  position:fixed; inset:0; z-index:68; background:rgba(4,7,14,.80); backdrop-filter:blur(10px);",
      "  display:none; place-items:center; padding:18px; pointer-events:auto;",
      "}",
      ".st-overlay.show{ display:grid; }",
      ".st-modal-box{",
      "  width:min(720px, 100%); max-height:88vh; overflow-y:auto; scrollbar-width:thin;",
      "  background:rgba(16,20,28,.97); border:1px solid rgba(244,196,84,.45); border-radius:20px;",
      "  padding:22px 24px; box-shadow:0 24px 64px rgba(0,0,0,.78); color:#e8eaed;",
      "}",
      ".st-modal-head{ display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,.08); padding-bottom:12px; }",
      ".st-modal-head h2{ margin:3px 0 0; font-size:21px; color:#fff; }",
      ".st-close-btn{ width:32px; height:32px; border-radius:50%; background:rgba(255,255,255,.08); border:1px solid rgba(255,255,255,.15); color:#fff; font-size:15px; flex:none; }",
      ".st-close-btn:hover{ border-color:#f28b82; color:#f28b82; }",

      /* Pestañas del Diario */
      ".st-tabs{ display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px; }",
      ".st-tab{ background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12); color:#9aa0a6; border-radius:10px; padding:7px 13px; font-size:12px; font-weight:700; }",
      ".st-tab.active{ background:rgba(244,196,84,.18); border-color:#f4c454; color:#f4c454; }",
      ".st-grid{ display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:10px; }",
      ".st-card{ background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.1); border-radius:12px; padding:12px; }",
      ".st-card.found{ border-color:rgba(94,234,212,.5); background:rgba(94,234,212,.06); }",
      ".st-card h4{ margin:4px 0 4px; font-size:13.5px; color:#f4c454; }",
      ".st-card p{ margin:0; font-size:12px; line-height:1.48; color:#cbd5e1; }",
      ".st-badge{ display:inline-block; font-family:'IBM Plex Mono', monospace; font-size:10px; padding:2px 7px; border-radius:999px; background:rgba(255,255,255,.08); color:#9aa0a6; }",
      ".st-card.found .st-badge{ background:rgba(94,234,212,.2); color:#5eead4; }",

      /* Puzzle del Intihuatana */
      ".st-dial-grid{ display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin:16px 0; }",
      ".st-dial-card{ background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.14); border-radius:14px; padding:14px; text-align:center; }",
      ".st-dial-card.aligned{ border-color:#5eead4; background:rgba(94,234,212,.1); box-shadow:0 0 18px rgba(94,234,212,.18); }",
      ".st-dial-ring{ width:76px; height:76px; margin:8px auto 10px; border-radius:50%; border:3px solid #f4c454; display:grid; place-items:center; font-size:24px; transition:transform .25s ease; background:rgba(0,0,0,.35); }",
      ".st-dial-val{ font-family:'IBM Plex Mono', monospace; font-size:12px; color:#f4c454; margin-bottom:8px; }",

      /* Toast de Notificaciones */
      "#story-toast{",
      "  position:fixed; top:62px; left:50%; transform:translateX(-50%) translateY(-10px); z-index:80;",
      "  background:rgba(12,18,28,.95); border:1.5px solid #f4c454; border-radius:12px;",
      "  padding:10px 18px; color:#fff; font-size:13px; font-weight:700; box-shadow:0 12px 32px rgba(0,0,0,.6);",
      "  opacity:0; pointer-events:none; transition:opacity .25s ease, transform .25s ease; display:flex; align-items:center; gap:9px;",
      "}",
      "#story-toast.show{ opacity:1; transform:translateX(-50%) translateY(0); }",

      "@media (max-width: 900px){",
      "  .st-acts-preview{ grid-template-columns:1fr; }",
      "  .st-dial-grid{ grid-template-columns:1fr; }",
      "  #story-hud{ top:auto; bottom:140px; right:10px; width:220px; }",
      "  #story-globe-pill{ top:auto; bottom:102px; }",
      "}"
    ].join("\n");

    var style = document.createElement("style");
    style.id = "historia-styles";
    style.textContent = css;
    document.head.appendChild(style);
  }

  /* ==================== CREACIÓN DEL DOM DE HISTORIA ==================== */
  var dom = {};
  var uiBuilt = false;

  function buildUI(){
    if (uiBuilt) return;
    uiBuilt = true;

    // 1. Pantalla de Título
    var titleEl = document.createElement("div");
    titleEl.id = "story-title-screen";
    titleEl.innerHTML = [
      '<div class="st-title-card">',
      '  <div class="st-kicker">Tierra · Civilizaciones Antiguas 3D · Saga Estelar (5 Actos)</div>',
      '  <h1>Crónicas del Primer Horizonte</h1>',
      '  <p class="st-sub">Una anomalía de oricalco enlaza las civilizaciones antiguas de la Tierra con un mapa estelar hacia <b>45 Mundos Habitables</b> y el <b>Grupo Local de 6 Galaxias</b>. Encarna a <b>Elena Valdés</b>, restaura los Tres Sellos, aborda tu nave espacial <b>«Horizonte-I»</b> y cruza la galaxia.</p>',
      '  <div class="st-acts-preview">',
      '    <div class="st-act-pill"><b>Acto I · 9600 a.C.</b><span>🔱 La Atlántida<br>El Fuego del Oricalco</span></div>',
      '    <div class="st-act-pill"><b>Acto II · 2560 a.C.</b><span>🏺 Antiguo Egipto<br>El Juramento de la Esfinge</span></div>',
      '    <div class="st-act-pill"><b>Acto III · 1470 d.C.</b><span>🦙 Machu Picchu<br>El Amarre del Sol</span></div>',
      '    <div class="st-act-pill cosmos"><b>Acto IV · Vía Láctea</b><span>🪐 45 Mundos Habitables<br>El Puente Estelar</span></div>',
      '    <div class="st-act-pill cosmos"><b>Acto V · Grupo Local</b><span>✨ El Archivo Galáctico<br>6 Galaxias</span></div>',
      '  </div>',
      '  <div class="st-btn-row">',
      '    <button type="button" class="st-btn primary" id="st-btn-new">▶ Nueva Aventura (Desde Acto I)</button>',
      '    <button type="button" class="st-btn secondary" id="st-btn-continue">⏩ Continuar Aventura</button>',
      '    <button type="button" class="st-btn" id="st-btn-space" style="border-color:rgba(94,234,212,.55);color:#5eead4;">🚀 Despegar al Espacio (Nave + 45 Mundos + Galaxias)</button>',
      '    <button type="button" class="st-btn" id="st-btn-free">🌍 Explorar el Planeta Libremente</button>',
      '  </div>',
      '</div>'
    ].join("");
    document.body.appendChild(titleEl);

    // 2. Píldora de campaña en modo Globo
    var globePill = document.createElement("div");
    globePill.id = "story-globe-pill";
    globePill.innerHTML = [
      '<span>🧭 <b id="st-globe-act">Crónicas del Primer Horizonte</b> · <span id="st-globe-obj">Explora o inicia la campaña</span></span>',
      '<button type="button" id="st-globe-go">Ir al Objetivo</button>',
      '<button type="button" id="st-globe-journal">📖 Diario [J]</button>'
    ].join("");
    document.body.appendChild(globePill);

    // 3. HUD de Misión Activa en Ciudad
    var hud = document.createElement("aside");
    hud.id = "story-hud";
    hud.setAttribute("aria-label", "Misión activa");
    hud.innerHTML = [
      '<div class="st-hud-head">',
      '  <span class="st-hud-act" id="st-hud-act">ACTO I · LA ATLÁNTIDA</span>',
      '  <div class="st-hud-tools">',
      '    <button type="button" class="st-mini-btn" id="st-hud-journal" title="Abrir Diario (J)">📖 [J]</button>',
      '    <button type="button" class="st-mini-btn" id="st-hud-toggle" title="Contraer/Expandir">−</button>',
      '  </div>',
      '</div>',
      '<div class="st-hud-body">',
      '  <div class="st-hud-title" id="st-hud-title">El Fuego del Oricalco</div>',
      '  <div class="st-hud-obj" id="st-hud-obj">Habla con Timaeo junto a la Puerta Sur.</div>',
      '  <div class="st-hud-tracker" id="st-hud-tracker">',
      '    <span><span class="st-arrow" id="st-hud-arrow">⬆</span> <span id="st-hud-target-lbl">Objetivo</span></span>',
      '    <span id="st-hud-dist">-- m</span>',
      '  </div>',
      '  <div class="st-hud-stats">',
      '    <span>Reliquias: <b id="st-stat-relics">0/3</b></span>',
      '    <span>Ecos: <b id="st-stat-echoes">0/8</b></span>',
      '  </div>',
      '  <button type="button" class="st-hud-cta" id="st-hud-travel" style="display:none">✈️ Viajar al Siguiente Acto</button>',
      '</div>'
    ].join("");
    document.body.appendChild(hud);

    // 4. Prompt de Interacción de Historia
    var promptEl = document.createElement("div");
    promptEl.id = "story-prompt";
    promptEl.innerHTML = [
      '<kbd>E</kbd>',
      '<span id="st-prompt-text">Hablar</span>',
      '<button type="button" class="st-mini-btn" id="st-prompt-btn" style="border-color:#5eead4;color:#5eead4">Interactuar</button>'
    ].join("");
    document.body.appendChild(promptEl);

    // 5. Cuadro de Diálogo
    var dlg = document.createElement("div");
    dlg.id = "story-dialogue";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-label", "Diálogo narrativo");
    dlg.innerHTML = [
      '<div class="st-dlg-row">',
      '  <div class="st-portrait" id="st-dlg-portrait">🧭</div>',
      '  <div class="st-dlg-content">',
      '    <div class="st-dlg-role" id="st-dlg-role">—</div>',
      '    <div class="st-dlg-name" id="st-dlg-name">—</div>',
      '    <p class="st-dlg-text" id="st-dlg-text"></p>',
      '  </div>',
      '</div>',
      '<div class="st-dlg-actions" id="st-dlg-actions"></div>'
    ].join("");
    document.body.appendChild(dlg);

    // 6. Modal Genérico (Prólogo / Acertijo / Victoria)
    var modalOverlay = document.createElement("div");
    modalOverlay.id = "story-modal-overlay";
    modalOverlay.className = "st-overlay";
    modalOverlay.innerHTML = '<div class="st-modal-box" id="story-modal-box"></div>';
    document.body.appendChild(modalOverlay);

    // 7. Modal de Diario / Inventario / Códice
    var journalOverlay = document.createElement("div");
    journalOverlay.id = "story-journal-overlay";
    journalOverlay.className = "st-overlay";
    journalOverlay.innerHTML = [
      '<div class="st-modal-box">',
      '  <div class="st-modal-head">',
      '    <div>',
      '      <div class="st-kicker" style="margin:0;text-align:left">Archivo del Meridiano · Diario de Elena Valdés</div>',
      '      <h2>Códice del Primer Horizonte</h2>',
      '    </div>',
      '    <button type="button" class="st-close-btn" id="st-journal-close" aria-label="Cerrar Diario">✕</button>',
      '  </div>',
      '  <div class="st-tabs" id="st-journal-tabs">',
      '    <button type="button" class="st-tab active" data-tab="campaign">📜 Campaña</button>',
      '    <button type="button" class="st-tab" data-tab="space">🌌 Acto IV–V · Espacio</button>',
      '    <button type="button" class="st-tab" data-tab="relics">💎 Reliquias e Inventario</button>',
      '    <button type="button" class="st-tab" data-tab="echoes">🌍 Ecos (8 Civs)</button>',
      '    <button type="button" class="st-tab" data-tab="chars">👤 Personajes</button>',
      '    <button type="button" class="st-tab" data-tab="credits">🎬 Créditos</button>',
      '  </div>',
      '  <div id="st-journal-content"></div>',
      '</div>'
    ].join("");
    document.body.appendChild(journalOverlay);

    // 8. Toast
    var toastEl = document.createElement("div");
    toastEl.id = "story-toast";
    document.body.appendChild(toastEl);

    dom = {
      titleEl: titleEl,
      btnNew: document.getElementById("st-btn-new"),
      btnContinue: document.getElementById("st-btn-continue"),
      btnSpace: document.getElementById("st-btn-space"),
      btnFree: document.getElementById("st-btn-free"),
      globePill: globePill,
      globeAct: document.getElementById("st-globe-act"),
      globeObj: document.getElementById("st-globe-obj"),
      globeGo: document.getElementById("st-globe-go"),
      globeJournal: document.getElementById("st-globe-journal"),
      hud: hud,
      hudAct: document.getElementById("st-hud-act"),
      hudTitle: document.getElementById("st-hud-title"),
      hudObj: document.getElementById("st-hud-obj"),
      hudTracker: document.getElementById("st-hud-tracker"),
      hudArrow: document.getElementById("st-hud-arrow"),
      hudTargetLbl: document.getElementById("st-hud-target-lbl"),
      hudDist: document.getElementById("st-hud-dist"),
      hudTravel: document.getElementById("st-hud-travel"),
      statRelics: document.getElementById("st-stat-relics"),
      statEchoes: document.getElementById("st-stat-echoes"),
      promptEl: promptEl,
      promptText: document.getElementById("st-prompt-text"),
      promptBtn: document.getElementById("st-prompt-btn"),
      dlg: dlg,
      dlgPortrait: document.getElementById("st-dlg-portrait"),
      dlgRole: document.getElementById("st-dlg-role"),
      dlgName: document.getElementById("st-dlg-name"),
      dlgText: document.getElementById("st-dlg-text"),
      dlgActions: document.getElementById("st-dlg-actions"),
      modalOverlay: modalOverlay,
      modalBox: document.getElementById("story-modal-box"),
      journalOverlay: journalOverlay,
      journalContent: document.getElementById("st-journal-content"),
      toastEl: toastEl
    };

    bindUIEvents();
    updateTitleButtons();
  }

  function updateTitleButtons(){
    var hasSave = state.started && (state.step !== "atl_talk_timaeo" || state.prologueSeen || countRelics() > 0 || countEchoes() > 0);
    dom.btnContinue.disabled = !hasSave;
    dom.btnContinue.style.display = hasSave ? "flex" : "none";
  }

  /* ==================== UTILIDADES DE ESTADO Y OBJETIVOS ==================== */
  function countRelics(){
    var c = 0;
    if (state.relics.atlantis) c++;
    if (state.relics.egypt) c++;
    if (state.relics.inca) c++;
    return c;
  }

  function countEchoes(){
    var c = 0;
    for (var k in state.echoes){ if (state.echoes[k]) c++; }
    return c;
  }

  function countInscriptions(){
    var c = 0;
    for (var k in state.inscriptions){ if (state.inscriptions[k]) c++; }
    return c;
  }

  function countBraziers(){
    var c = 0;
    if (state.atlBraziers.b1) c++;
    if (state.atlBraziers.b2) c++;
    if (state.atlBraziers.b3) c++;
    return c;
  }

  function getCivById(id){
    for (var i = 0; i < API.CIVILIZATIONS.length; i++){
      if (API.CIVILIZATIONS[i].id === id) return API.CIVILIZATIONS[i];
    }
    return null;
  }

  function travelToCiv(civId){
    var civ = getCivById(civId);
    if (!civ) return;
    closeAllModals();
    API.enterCity(civ, null);
  }

  function getMissionDescriptor(){
    var bCount = countBraziers();
    switch (state.step){
      case "atl_talk_timaeo":
        return {
          actLabel: "ACTO I · LA ATLÁNTIDA",
          title: "El Fuego del Oricalco",
          desc: "Habla con Timaeo, Guardián de los Anillos, junto a la Puerta Sur.",
          civId: "atlantis",
          target: { x: 4.5, z: 59, label: "Timaeo (Puerta Sur)" }
        };
      case "atl_braziers":
        var nextB = !state.atlBraziers.b1 ? { x: -7.5, z: 59, label: "Brasero I (Anillo Bronce)" }
                  : (!state.atlBraziers.b2 ? { x: 0, z: 40, label: "Brasero II (Anillo Plata)" }
                  : { x: -10.5, z: -10.5, label: "Brasero III (Manantial)" });
        return {
          actLabel: "ACTO I · LA ATLÁNTIDA",
          title: "El Fuego del Oricalco",
          desc: "Reenciende los 3 Braseros de Resonancia (" + bCount + "/3) saboteados por la Orden del Eclipse.",
          civId: "atlantis",
          target: nextB
        };
      case "atl_relic":
        return {
          actLabel: "ACTO I · LA ATLÁNTIDA",
          title: "El Fuego del Oricalco",
          desc: "Recoge el Astrolabio de Oricalco en el atrio del Gran Templo de Poseidón.",
          civId: "atlantis",
          target: { x: 0, z: 8.8, label: "Astrolabio de Oricalco" }
        };
      case "atl_talk_clito":
        return {
          actLabel: "ACTO I · LA ATLÁNTIDA",
          title: "El Fuego del Oricalco",
          desc: "Habla con Clito, Suma Sacerdotisa, al pie de la escalinata del Templo de Poseidón.",
          civId: "atlantis",
          target: { x: -4.2, z: 16.5, label: "Clito (Escalinata)" }
        };
      case "egy_talk_imhotep":
        return {
          actLabel: "ACTO II · ANTIGUO EGIPTO",
          title: "El Juramento de la Esfinge",
          desc: "Viaja a Guiza y habla con Imhotep el Joven cerca de la Gran Esfinge.",
          civId: "egypt",
          target: { x: 41, z: 16, label: "Imhotep el Joven" }
        };
      case "egy_sphinx_puzzle":
        return {
          actLabel: "ACTO II · ANTIGUO EGIPTO",
          title: "El Juramento de la Esfinge",
          desc: "Resuelve el acertijo estelar en la Estela del Sueño entre las garras de la Esfinge.",
          civId: "egypt",
          target: { x: 33.5, z: 12, label: "Estela del Sueño" }
        };
      case "egy_relic":
        return {
          actLabel: "ACTO II · ANTIGUO EGIPTO",
          title: "El Juramento de la Esfinge",
          desc: "Sube al portal ceremonial de la Gran Pirámide de Keops y recupera el Piramidión de Electro.",
          civId: "egypt",
          target: { x: -14.5, z: -25, label: "Piramidión de Electro" }
        };
      case "egy_talk_neferet":
        return {
          actLabel: "ACTO II · ANTIGUO EGIPTO",
          title: "El Juramento de la Esfinge",
          desc: "Reúnete con Neferet en la Sala Hipóstila para descifrar la ruta hacia los Andes.",
          civId: "egypt",
          target: { x: 37, z: -4, label: "Neferet (Sala Hipóstila)" }
        };
      case "inc_talk_amaru":
        return {
          actLabel: "ACTO III · MACHU PICCHU",
          title: "El Amarre del Sol",
          desc: "Viaja a Machu Picchu y busca al Amauta Amaru en la Plaza Sagrada.",
          civId: "inca",
          target: { x: 3.8, z: 29, label: "Amauta Amaru" }
        };
      case "inc_collect_items":
        var nextInc = !state.incQuipuFound
          ? { x: 0, z: 46, label: "Quipu Estelar (Andenes)" }
          : { x: 10.5, z: 0, label: "Disco Solar de Inti" };
        var cntI = (state.incQuipuFound ? 1 : 0) + (state.incIntiFound ? 1 : 0);
        return {
          actLabel: "ACTO III · MACHU PICCHU",
          title: "El Amarre del Sol",
          desc: "Recupera el Quipu Estelar en los Andenes y el Disco de Inti en el Torreón del Sol (" + cntI + "/2).",
          civId: "inca",
          target: nextInc
        };
      case "inc_intihuatana":
        return {
          actLabel: "ACTO III · MACHU PICCHU",
          title: "El Amarre del Sol",
          desc: "Asciende a la Pirámide del Intihuatana, confronta a Vesper y alinea el Solsticio.",
          civId: "inca",
          target: { x: -18, z: -11.5, label: "Altar del Intihuatana" }
        };
      default:
        var wp = (window.GameWorlds && typeof window.GameWorlds.getProgress === "function")
          ? window.GameWorlds.getProgress()
          : null;
        if (wp && !wp.completed){
          var sm = window.GameWorlds.STELLAR_MISSIONS && window.GameWorlds.STELLAR_MISSIONS[wp.stepIndex];
          var targetPlanet = sm ? sm.planet : "Próxima Centauri b";
          return {
            actLabel: "ACTO IV · EL PUENTE ESTELAR",
            title: "Rumbo a " + targetPlanet,
            desc: "Aborda tu nave espacial «Horizonte-I» ([E] junto a la nave o botón 🚀 Mi Nave) y despega hacia los 45 Mundos Habitables (" + wp.cosmicRelics + "/3 Reliquias Cósmicas).",
            civId: null,
            spaceTarget: "mundos",
            target: null
          };
        }
        if (wp && !wp.zetaArchiveScanned){
          return {
            actLabel: "ACTO V · GRUPO LOCAL",
            title: "El Archivo Galáctico",
            desc: "Despega en «Horizonte-I» hacia el Grupo Local de 6 galaxias y la Vía Láctea 3D para registrar el Archivo Galáctico.",
            civId: null,
            spaceTarget: "localgroup",
            target: null
          };
        }
        return {
          actLabel: "SAGA COMPLETADA (ACTOS I–V)",
          title: "Primer y Segundo Horizonte Sellados",
          desc: "¡Has unido la historia de la Tierra con las estrellas! Explora libremente las 11 civilizaciones, los 45 Mundos Habitables y el Grupo Local de 6 galaxias.",
          civId: null,
          spaceTarget: "mundos",
          target: null
        };
    }
  }

  /* ==================== NOTIFICACIONES TOAST ==================== */
  var toastTimer = null;
  function showToast(msg, icon){
    if (!dom.toastEl) return;
    dom.toastEl.innerHTML = '<span>' + (icon || "✨") + '</span><span>' + msg + '</span>';
    dom.toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){
      dom.toastEl.classList.remove("show");
    }, 3600);
  }

  /* ==================== GESTIÓN DE PAUSA Y MODALES ==================== */
  var storyModalOpen = false;

  function setStoryModalOpen(isOpen){
    storyModalOpen = isOpen;
    API.paused = isOpen;
    if (isOpen && document.pointerLockElement && document.exitPointerLock){
      try { document.exitPointerLock(); } catch (e) {}
    }
  }

  function closeAllModals(){
    dom.dlg.classList.remove("show");
    dom.modalOverlay.classList.remove("show");
    dom.journalOverlay.classList.remove("show");
    setStoryModalOpen(false);
  }

  /* ==================== SISTEMA DE DIÁLOGOS ==================== */
  var activeDialogue = null;

  function openDialogue(cfg){
    // cfg: { name, role, portrait, lines: [str,...], onFinish, choices: [{label, primary, action}] }
    activeDialogue = {
      name: cfg.name,
      role: cfg.role || "",
      portrait: cfg.portrait || "🧭",
      lines: cfg.lines || [""],
      idx: 0,
      onFinish: cfg.onFinish || null,
      choices: cfg.choices || null
    };
    setStoryModalOpen(true);
    dom.dlg.classList.add("show");
    renderDialogueStep();
    playStorySFX("dialogue");
  }

  function renderDialogueStep(){
    if (!activeDialogue) return;
    var d = activeDialogue;
    dom.dlgPortrait.textContent = d.portrait;
    dom.dlgRole.textContent = d.role;
    dom.dlgName.textContent = d.name;
    dom.dlgText.textContent = d.lines[d.idx] || "";
    dom.dlgActions.innerHTML = "";

    var isLast = d.idx >= d.lines.length - 1;
    if (!isLast){
      var nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "st-dlg-btn primary";
      nextBtn.textContent = "Continuar (" + (d.idx + 1) + "/" + d.lines.length + ") →";
      nextBtn.addEventListener("click", function(){
        d.idx++;
        renderDialogueStep();
      });
      dom.dlgActions.appendChild(nextBtn);
    } else if (d.choices && d.choices.length){
      d.choices.forEach(function(ch){
        var b = document.createElement("button");
        b.type = "button";
        b.className = "st-dlg-btn" + (ch.primary ? " primary" : "");
        b.textContent = ch.label;
        b.addEventListener("click", function(){
          dom.dlg.classList.remove("show");
          activeDialogue = null;
          setStoryModalOpen(false);
          if (typeof ch.action === "function") ch.action();
        });
        dom.dlgActions.appendChild(b);
      });
    } else {
      var doneBtn = document.createElement("button");
      doneBtn.type = "button";
      doneBtn.className = "st-dlg-btn primary";
      doneBtn.textContent = "Entendido";
      doneBtn.addEventListener("click", function(){
        var cb = d.onFinish;
        dom.dlg.classList.remove("show");
        activeDialogue = null;
        setStoryModalOpen(false);
        if (typeof cb === "function") cb();
      });
      dom.dlgActions.appendChild(doneBtn);
    }
  }

  /* ==================== PRÓLOGO, ACERTIJOS Y VICTORIA ==================== */
  function showPrologueModal(){
    state.started = true;
    state.mode = "campaign";
    state.prologueSeen = true;
    saveState();
    setStoryModalOpen(true);
    dom.modalBox.innerHTML = [
      '<div class="st-modal-head">',
      '  <div>',
      '    <div class="st-kicker" style="margin:0;text-align:left">Prólogo · Archivo del Meridiano</div>',
      '    <h2>El Pulso del Primer Horizonte</h2>',
      '  </div>',
      '</div>',
      '<p style="font-size:14px;line-height:1.68;color:#d2d6dc;margin:0 0 12px;">',
      '  <b>Año 2026.</b> Los satélites geomagnéticos detectan una señal imposible: un arco de energía latente conecta tres puntos exactos del planeta separados por océanos y milenios — <b>La Atlántida (9600 a.C.)</b>, <b>Guiza (2560 a.C.)</b> y <b>Machu Picchu (1470 d.C.)</b>.',
      '</p>',
      '<p style="font-size:14px;line-height:1.68;color:#d2d6dc;margin:0 0 12px;">',
      '  Como la arqueoastrónoma <b>Elena Valdés</b>, descubres que la clandestina <b>Orden del Eclipse</b>, liderada por el enigmático <b>Vesper</b>, ha infiltrado el pasado para apagar los <b>Tres Sellos del Primer Horizonte</b> y fragmentar la memoria histórica de la humanidad.',
      '</p>',
      '<p style="font-size:14px;line-height:1.68;color:#5eead4;margin:0 0 18px;">',
      '  Tu misión: desciende a cada civilización en su siglo de oro, colabora con sus guardianes, resuelve sus acertijos ancestrales y reúne las Tres Reliquias antes de que el Solsticio sea desatado.',
      '</p>',
      '<div style="display:flex;justify-content:flex-end;gap:10px;">',
      '  <button type="button" class="st-btn primary" id="st-prologue-go">🔱 Descender a La Atlántida (Acto I) →</button>',
      '</div>'
    ].join("");
    dom.modalOverlay.classList.add("show");
    document.getElementById("st-prologue-go").addEventListener("click", function(){
      dom.modalOverlay.classList.remove("show");
      setStoryModalOpen(false);
      travelToCiv("atlantis");
      showToast("Acto I iniciado: Habla con Timaeo junto a la Puerta Sur", "🔱");
    });
  }

  function showSphinxPuzzleModal(){
    var qIdx = 0;
    var questions = [
      {
        q: "I. «Miro siempre hacia el nacimiento del astro rey. ¿Qué fenómeno marca el despertar del Sello Solar de Guiza?»",
        opts: [
          { txt: "El Equinoccio y la salida del Sol por el Este", ok: true },
          { txt: "La crecida invernal de las nieves del norte", ok: false },
          { txt: "El ocaso de la luna nueva en el oeste", ok: false }
        ],
        hint: "Piensa hacia qué punto cardinal mira eternamente la Gran Esfinge de Guiza."
      },
      {
        q: "II. «Tres pirámides reflejan en la arena el cinturón de un cazador celestial que los egipcios llamamos Sah. ¿Qué constelación es?»",
        opts: [
          { txt: "La Osa Mayor", ok: false },
          { txt: "El Cinturón de Orión", ok: true },
          { txt: "La Cruz del Sur", ok: false }
        ],
        hint: "Las tres estrellas centrales alineadas sobre el desierto nocturno."
      },
      {
        q: "III. «¿Qué principio cósmico de verdad, equilibrio y orden juran custodiar los constructores del Primer Horizonte?»",
        opts: [
          { txt: "Ma'at, el orden y la armonía del universo", ok: true },
          { txt: "Apofis, la serpiente del caos", ok: false },
          { txt: "El olvido de los ancestros", ok: false }
        ],
        hint: "La diosa representada con la pluma de la verdad en la balanza."
      }
    ];

    function renderQ(errMsg){
      var cur = questions[qIdx];
      dom.modalBox.innerHTML = [
        '<div class="st-modal-head">',
        '  <div>',
        '    <div class="st-kicker" style="margin:0;text-align:left">Acertijo del Acto II · Estela del Sueño (' + (qIdx + 1) + '/3)</div>',
        '    <h2>El Juramento de la Gran Esfinge</h2>',
        '  </div>',
        '  <button type="button" class="st-close-btn" id="st-puz-close">✕</button>',
        '</div>',
        '<p style="font-size:15px;line-height:1.65;color:#f4c454;margin:0 0 14px;">' + cur.q + '</p>',
        errMsg ? '<p style="font-size:12.5px;color:#f28b82;background:rgba(242,139,130,.1);border:1px solid rgba(242,139,130,.35);padding:8px 11px;border-radius:10px;margin:0 0 12px;">⚠️ ' + errMsg + '</p>' : '',
        '<div id="st-sphinx-opts" style="display:flex;flex-direction:column;gap:9px;"></div>'
      ].join("");

      document.getElementById("st-puz-close").addEventListener("click", closeAllModals);
      var list = document.getElementById("st-sphinx-opts");
      cur.opts.forEach(function(o){
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "st-btn";
        btn.style.justifyContent = "flex-start";
        btn.textContent = "✦ " + o.txt;
        btn.addEventListener("click", function(){
          if (o.ok){
            playStorySFX("puzzle");
            qIdx++;
            if (qIdx >= questions.length){
              state.egySphinxSolved = true;
              if (state.step === "egy_sphinx_puzzle") state.step = "egy_relic";
              saveState();
              closeAllModals();
              rebuildStoryEntities();
              updateHUD();
              showToast("¡Sello de la Esfinge resuelto! Sube al portal de la Gran Pirámide de Keops", "🏺");
            } else {
              renderQ(null);
            }
          } else {
            renderQ("La Estela permanece en silencio. Pista: " + cur.hint);
          }
        });
        list.appendChild(btn);
      });
    }

    setStoryModalOpen(true);
    dom.modalOverlay.classList.add("show");
    renderQ(null);
  }

  function showIntihuatanaPuzzleModal(){
    // 3 discos solares que deben alinearse en la posición del Solsticio (0° = Sol Cenital)
    var dials = [
      { name: "Disco de La Atlántida", icon: "🔱", val: 2, target: 0, labels: ["Solsticio (0°)", "Ocaso (90°)", "Abismo (180°)", "Alba (270°)"] },
      { name: "Disco de Guiza", icon: "🏺", val: 3, target: 0, labels: ["Cenit de Ra (0°)", "Orión Este (90°)", "Nilo Sur (180°)", "Sombra (270°)"] },
      { name: "Disco de Machu Picchu", icon: "☀️", val: 1, target: 0, labels: ["Inti Raymi (0°)", "Bruma (90°)", "Noche Andina (180°)", "Alba (270°)"] }
    ];

    function renderDials(){
      var allOk = dials.every(function(d){ return d.val === d.target; });
      dom.modalBox.innerHTML = [
        '<div class="st-modal-head">',
        '  <div>',
        '    <div class="st-kicker" style="margin:0;text-align:left">Acertijo Final · Acto III · Pirámide del Intihuatana</div>',
        '    <h2>Alineación del Primer Horizonte</h2>',
        '  </div>',
        '  <button type="button" class="st-close-btn" id="st-inti-close">✕</button>',
        '</div>',
        '<p style="font-size:13.5px;line-height:1.6;color:#cbd5e1;margin:0 0 10px;">Gira los tres discos ceremoniales hasta alinear cada civilización en su <b>punto solar de 0°</b> para sellar el Primer Horizonte e impedir el Eclipse.</p>',
        '<div class="st-dial-grid" id="st-dials-wrap"></div>',
        '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">',
        '  <button type="button" class="st-btn primary" id="st-inti-seal" ' + (allOk ? '' : 'disabled') + '>✨ Sellar el Primer Horizonte</button>',
        '</div>'
      ].join("");

      document.getElementById("st-inti-close").addEventListener("click", closeAllModals);
      var wrap = document.getElementById("st-dials-wrap");
      dials.forEach(function(d, idx){
        var aligned = d.val === d.target;
        var card = document.createElement("div");
        card.className = "st-dial-card" + (aligned ? " aligned" : "");
        card.innerHTML = [
          '<div style="font-size:12px;font-weight:700;color:#e8eaed;">' + d.name + '</div>',
          '<div class="st-dial-ring" style="transform:rotate(' + (d.val * 90) + 'deg)">' + d.icon + '</div>',
          '<div class="st-dial-val">' + (aligned ? "✔ " : "") + d.labels[d.val] + '</div>',
          '<button type="button" class="st-mini-btn" data-dial="' + idx + '" style="width:100%;padding:6px;">↻ Girar 90°</button>'
        ].join("");
        wrap.appendChild(card);
      });

      wrap.querySelectorAll("[data-dial]").forEach(function(btn){
        btn.addEventListener("click", function(){
          var i = parseInt(btn.getAttribute("data-dial"), 10);
          dials[i].val = (dials[i].val + 1) % 4;
          playStorySFX("puzzle");
          renderDials();
        });
      });

      var sealBtn = document.getElementById("st-inti-seal");
      if (sealBtn && allOk){
        sealBtn.addEventListener("click", function(){
          state.incSolsticeSolved = true;
          state.act = 4;
          state.step = "victory";
          state.victoryShown = true;
          saveState();
          closeAllModals();
          rebuildStoryEntities();
          updateHUD();
          playStorySFX("complete");
          // Transición dramática al amanecer dorado
          try { API.applyCityTimeOfDay("dawn"); } catch (e) {}
          showVictoryModal();
        });
      }
    }

    setStoryModalOpen(true);
    dom.modalOverlay.classList.add("show");
    renderDials();
  }

  function showVictoryModal(){
    var mins = Math.max(1, Math.round(state.playTimeSec / 60));
    var wp = (window.GameWorlds && typeof window.GameWorlds.getProgress === "function")
      ? window.GameWorlds.getProgress()
      : { cosmicRelics: 0, visitedPlanets: 0 };
    setStoryModalOpen(true);
    dom.modalBox.innerHTML = [
      '<div style="text-align:center;padding:6px 4px;">',
      '  <div class="st-kicker">Fin de los Actos I–III · Se Abre el Puente Estelar</div>',
      '  <h2 style="font-size:27px;margin:4px 0 10px;background:linear-gradient(135deg,#fff,#f4c454,#5eead4);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">¡El Primer Horizonte Ha Sido Sellado!</h2>',
      '  <p style="font-size:13.8px;line-height:1.65;color:#d2d6dc;max-width:590px;margin:0 auto 12px;">',
      '    Al acoplarse el <b>Astrolabio de Oricalco</b>, el <b>Piramidión de Electro</b> y el <b>Disco Solar de Inti</b> sobre el Intihuatana, un haz dorado enlaza los Andes con Guiza y La Atlántida… pero en el cielo se proyecta un <b>mapa estelar secreto</b>: las antiguas civilizaciones trazaron una ruta hacia <b>45 Mundos Habitables</b> y las 6 galaxias del <b>Grupo Local</b>.',
      '  </p>',
      '  <p style="font-size:13.2px;line-height:1.58;color:#5eead4;max-width:570px;margin:0 auto 16px;">',
      '    <b>¡Vesper ha huido al espacio profundo!</b> Tu nave exploradora <b>«Horizonte-I»</b> aguarda encendida en la plataforma de lanzamiento para iniciar el <b>Acto IV: El Puente Estelar</b> y el <b>Acto V: Las 6 Galaxias</b>.',
      '  </p>',
      '  <div class="st-acts-preview" style="margin-bottom:16px;">',
      '    <div class="st-act-pill"><b>💎 Reliquias Tierra</b><span>' + countRelics() + ' / 3 Restauradas</span></div>',
      '    <div class="st-act-pill"><b>🌍 Ecos Históricos</b><span>' + countEchoes() + ' / 8 Descubiertos</span></div>',
      '    <div class="st-act-pill cosmos"><b>🌌 Reliquias Cósmicas</b><span>' + wp.cosmicRelics + ' / 3 · ' + wp.visitedPlanets + '/45 Mundos</span></div>',
      '    <div class="st-act-pill"><b>📜 Inscripciones</b><span>' + countInscriptions() + ' / 3 · ' + mins + ' min</span></div>',
      '  </div>',
      '  <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-bottom:10px;">',
      '    <button type="button" class="st-btn primary" id="st-vic-act4">🚀 Abordar Nave → Acto IV: 45 Mundos Habitables</button>',
      '    <button type="button" class="st-btn secondary" id="st-vic-galaxias">✨ Acto V: Las 6 Galaxias</button>',
      '  </div>',
      '  <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">',
      '    <button type="button" class="st-btn" id="st-vic-explore">🌍 Seguir Explorando las 11 Civilizaciones</button>',
      '    <button type="button" class="st-btn" id="st-vic-journal">📖 Abrir Códice Completo</button>',
      '  </div>',
      '</div>'
    ].join("");
    dom.modalOverlay.classList.add("show");
    document.getElementById("st-vic-act4").addEventListener("click", function(){
      closeAllModals();
      if (window.GameShip && typeof window.GameShip.launchToSpace === "function"){
        window.GameShip.launchToSpace("mundos");
      } else if (window.GameWorlds){
        window.GameWorlds.startActIV();
      }
    });
    document.getElementById("st-vic-galaxias").addEventListener("click", function(){
      closeAllModals();
      if (window.GameShip && typeof window.GameShip.launchToSpace === "function"){
        window.GameShip.launchToSpace("localgroup");
      } else if (window.GameWorlds){
        window.GameWorlds.openLocalGroup();
      }
    });
    document.getElementById("st-vic-explore").addEventListener("click", closeAllModals);
    document.getElementById("st-vic-journal").addEventListener("click", function(){
      closeAllModals();
      openJournal("space");
    });
  }

  /* ==================== DIARIO / INVENTARIO / CÓDICE ==================== */
  var currentJournalTab = "campaign";

  function openJournal(tab){
    currentJournalTab = tab || currentJournalTab || "campaign";
    setStoryModalOpen(true);
    dom.journalOverlay.classList.add("show");
    renderJournal();
  }

  function renderJournal(){
    var tabs = dom.journalOverlay.querySelectorAll(".st-tab");
    tabs.forEach(function(t){
      t.classList.toggle("active", t.getAttribute("data-tab") === currentJournalTab);
    });

    var html = "";
    var wp = (window.GameWorlds && typeof window.GameWorlds.getProgress === "function")
      ? window.GameWorlds.getProgress()
      : { stepIndex: 0, totalMissions: 4, cosmicRelics: 0, visitedPlanets: 0, landedPlanets: 0, completed: false, endingChoice: null, zetaExplored: false, zetaArchiveScanned: false };

    if (currentJournalTab === "campaign"){
      var m = getMissionDescriptor();
      var acts = [
        { num: 1, id: "atlantis", icon: "🔱", name: "Acto I · La Atlántida", sub: "El Fuego del Oricalco", done: !!state.relics.atlantis && state.act > 1 },
        { num: 2, id: "egypt", icon: "🏺", name: "Acto II · Antiguo Egipto", sub: "El Juramento de la Esfinge", done: !!state.relics.egypt && state.act > 2 },
        { num: 3, id: "inca", icon: "🦙", name: "Acto III · Machu Picchu", sub: "El Amarre del Sol", done: state.act >= 4 }
      ];
      html += '<div class="st-card found" style="margin-bottom:12px;">';
      html += '<span class="st-badge">' + m.actLabel + '</span>';
      html += '<h4>Misión Activa: ' + m.title + '</h4>';
      html += '<p>' + m.desc + '</p>';
      html += '</div>';
      html += '<div class="st-grid">';
      acts.forEach(function(a){
        var status = a.done ? "✔ Completado" : (state.act === a.num ? "▶ En curso" : "Pendiente");
        html += '<div class="st-card' + (a.done ? ' found' : '') + '">';
        html += '<span class="st-badge">' + status + '</span>';
        html += '<h4>' + a.icon + ' ' + a.name + '</h4>';
        html += '<p style="margin-bottom:10px;">' + a.sub + '</p>';
        html += '<button type="button" class="st-mini-btn" data-travel="' + a.id + '" style="width:100%;padding:6px;">✈️ Viajar aquí</button>';
        html += '</div>';
      });
      // Acto IV y Acto V (Expansión Espacial)
      html += '<div class="st-card' + (wp.completed ? ' found' : '') + '">';
      html += '<span class="st-badge">' + (wp.completed ? '✔ Completado' : (state.act >= 4 ? '▶ En curso' : 'Desbloqueado · Nave Lista')) + '</span>';
      html += '<h4>🪐 Acto IV · 45 Mundos Habitables</h4>';
      html += '<p style="margin-bottom:10px;">El Puente Estelar: Próxima b, TRAPPIST-1 e, K2-18 b y Kepler-442 b (' + wp.cosmicRelics + '/3 Reliquias Cósmicas).</p>';
      html += '<button type="button" class="st-mini-btn" data-space-launch="mundos" style="width:100%;padding:6px;border-color:#5eead4;color:#5eead4;">🚀 Despegar con Horizonte-I</button>';
      html += '</div>';

      html += '<div class="st-card' + (wp.zetaArchiveScanned ? ' found' : '') + '">';
      html += '<span class="st-badge">' + (wp.zetaArchiveScanned ? '✔ Archivo Registrado' : (wp.zetaExplored ? '▶ Explorado' : 'Epílogo Galáctico')) + '</span>';
      html += '<h4>✨ Acto V · Grupo Local y Galaxias</h4>';
      html += '<p style="margin-bottom:10px;">Estrella de Barnard, Tau Ceti, Vía Láctea 3D y el Grupo Local.</p>';
      html += '<button type="button" class="st-mini-btn" data-space-launch="localgroup" style="width:100%;padding:6px;border-color:#c4b5fd;color:#c4b5fd;">✨ Saltar al Grupo Local</button>';
      html += '</div>';
      html += '</div>';
    } else if (currentJournalTab === "space"){
      var missions = (window.GameWorlds && window.GameWorlds.STELLAR_MISSIONS) ? window.GameWorlds.STELLAR_MISSIONS : [];
      var wState = (window.GameWorlds && typeof window.GameWorlds.getState === "function") ? window.GameWorlds.getState() : { completedMissions: {} };
      html += '<div class="st-card found" style="margin-bottom:12px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">';
      html += '<div><span class="st-badge">NAVE EXPLORADORA «HORIZONTE-I»</span>';
      html += '<h4 style="margin-top:6px;">🌌 Expedición Interestelar (Actos IV – V)</h4>';
      html += '<p>Mundos visitados: <b>' + wp.visitedPlanets + '/45</b> · Aterrizajes: <b>' + wp.landedPlanets + '</b> · Reliquias Cósmicas: <b>' + wp.cosmicRelics + '/3</b>' + (wp.endingChoice ? (' · Final: <b>' + (wp.endingChoice === "sealed_sanctuary" ? "El Santuario Sellado" : "El Faro Abierto") + '</b>') : '') + '</p></div>';
      html += '<button type="button" class="st-mini-btn" id="st-open-ship-pc" style="padding:8px 13px;border-color:#f4c454;color:#f4c454;">🕹️ Abordar Nave «Horizonte-I»</button>';
      html += '</div>';

      html += '<div class="st-grid">';
      missions.forEach(function(sm){
        var done = !!(wState.completedMissions && wState.completedMissions[sm.id]);
        html += '<div class="st-card' + (done ? ' found' : '') + '">';
        html += '<span class="st-badge">' + (done ? '✔ COMPLETADO' : ('DESTINO ' + (sm.index + 1) + '/4')) + ' · ' + sm.earthLink + '</span>';
        html += '<h4>' + sm.relicIcon + ' ' + sm.planet + '</h4>';
        html += '<p style="margin-bottom:8px;"><b>' + sm.title + ':</b> ' + sm.objective + '</p>';
        html += '<button type="button" class="st-mini-btn" data-planet-jump="' + sm.planet + '" style="width:100%;padding:6px;">🚀 Saltar a ' + sm.planet + '</button>';
        html += '</div>';
      });
      html += '<div class="st-card' + (wp.zetaArchiveScanned ? ' found' : '') + '">';
      html += '<span class="st-badge">' + (wp.zetaArchiveScanned ? '✔ ARCHIVO REGISTRADO' : 'ACTO V · GRUPO LOCAL') + '</span>';
      html += '<h4>✨ Grupo Local y Vía Láctea 3D</h4>';
      html += '<p style="margin-bottom:8px;">Explora la Estrella de Barnard, Epsilon Eridani, Tau Ceti, la Vía Láctea 3D y el Grupo Local de Galaxias.</p>';
      html += '<button type="button" class="st-mini-btn" data-space-launch="localgroup" style="width:100%;padding:6px;border-color:#c4b5fd;color:#c4b5fd;">✨ Despegar al Grupo Local</button>';
      html += '</div>';
      html += '</div>';
    } else if (currentJournalTab === "relics"){
      html += '<div class="st-kicker" style="text-align:left;margin:4px 0 8px;">Reliquias Principales (' + countRelics() + '/3)</div>';
      html += '<div class="st-grid" style="margin-bottom:14px;">';
      ["atlantis", "egypt", "inca"].forEach(function(rk){
        var r = RELIC_INFO[rk];
        var ok = !!state.relics[rk];
        html += '<div class="st-card' + (ok ? ' found' : '') + '">';
        html += '<span class="st-badge">' + (ok ? '✔ EN INVENTARIO' : '🔒 POR DESCUBRIR') + '</span>';
        html += '<h4>' + r.icon + ' ' + (ok ? r.name : 'Reliquia Desconocida') + '</h4>';
        html += '<p>' + (ok ? r.desc : 'Completa el capítulo en ' + r.civ + ' para recuperar esta reliquia.') + '</p>';
        html += '</div>';
      });
      html += '</div>';
      html += '<div class="st-kicker" style="text-align:left;margin:4px 0 8px;">Inscripciones y Glifos (' + countInscriptions() + '/3)</div>';
      html += '<div class="st-grid">';
      ["atl_tablet", "egy_papyrus", "inc_chronicle"].forEach(function(ik){
        var ins = INSCRIPTION_INFO[ik];
        var ok = !!state.inscriptions[ik];
        html += '<div class="st-card' + (ok ? ' found' : '') + '">';
        html += '<span class="st-badge">' + (ok ? '✔ DESCIFRADA' : 'NO HALLADA') + '</span>';
        html += '<h4>' + ins.icon + ' ' + (ok ? ins.name : 'Inscripción de ' + ins.civ) + '</h4>';
        html += '<p>' + (ok ? ins.desc : 'Explora los alrededores de ' + ins.civ + ' para hallar este texto antiguo.') + '</p>';
        html += '</div>';
      });
      html += '</div>';
    } else if (currentJournalTab === "echoes"){
      html += '<p style="font-size:12.5px;color:#9aa0a6;margin:0 0 10px;">Las otras 8 civilizaciones del planeta conservan Ecos del Primer Horizonte (' + countEchoes() + '/8). Viaja a cada una para hablar con su cronista y recoger su reliquia menor.</p>';
      html += '<div class="st-grid">';
      Object.keys(ECHO_CIVS).forEach(function(cid){
        var ec = ECHO_CIVS[cid];
        var civObj = getCivById(cid);
        var ok = !!state.echoes[cid];
        html += '<div class="st-card' + (ok ? ' found' : '') + '">';
        html += '<span class="st-badge">' + (ok ? '✔ ECO REGISTRADO' : 'PENDIENTE') + '</span>';
        html += '<h4>' + ec.icon + ' ' + (civObj ? civObj.shortName : cid) + '</h4>';
        html += '<p style="margin-bottom:8px;"><b>' + ec.echoName + ':</b> ' + (ok ? ec.lore : 'Explora la ciudad y habla con ' + ec.npcName + '.') + '</p>';
        html += '<button type="button" class="st-mini-btn" data-travel="' + cid + '" style="width:100%;padding:5px;">✈️ Viajar</button>';
        html += '</div>';
      });
      html += '</div>';
    } else if (currentJournalTab === "chars"){
      html += '<div class="st-grid">';
      CHARACTER_BIOS.forEach(function(ch){
        html += '<div class="st-card found">';
        html += '<span class="st-badge">' + ch.role + '</span>';
        html += '<h4>' + ch.icon + ' ' + ch.name + '</h4>';
        html += '<p>' + ch.bio + '</p>';
        html += '</div>';
      });
      html += '</div>';
    } else if (currentJournalTab === "credits"){
      html += '<div class="st-card found" style="text-align:center;padding:20px;">';
      html += '<div class="st-kicker">Tierra · Civilizaciones Antiguas 3D</div>';
      html += '<h3 style="margin:4px 0 8px;color:#f4c454;">Crónicas del Primer Horizonte</h3>';
      html += '<p style="margin-bottom:10px;">Experiencia interactiva 3D en español sobre 11 civilizaciones antiguas reconstruidas en su apogeo.</p>';
      html += '<p style="color:#9aa0a6;font-size:12px;">Motor 3D: Three.js r186 · Capa Narrativa, Misiones, Diálogos y Puzzles: Módulo Historia · Iluminación y Post-proceso: Módulo Gráficos · Audio Procedural y Configuración: Módulo Config.</p>';
      if (state.act >= 4){
        html += '<button type="button" class="st-btn primary" id="st-replay-victory" style="margin:14px auto 0;">🏆 Ver Pantalla de Victoria</button>';
      }
      html += '</div>';
    }

    dom.journalContent.innerHTML = html;
    dom.journalContent.querySelectorAll("[data-travel]").forEach(function(btn){
      btn.addEventListener("click", function(){
        travelToCiv(btn.getAttribute("data-travel"));
      });
    });
    dom.journalContent.querySelectorAll("[data-space-launch]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var target = btn.getAttribute("data-space-launch");
        closeAllModals();
        if (window.GameShip && typeof window.GameShip.launchToSpace === "function"){
          window.GameShip.launchToSpace(target);
        } else if (window.GameWorlds){
          if (target === "localgroup") window.GameWorlds.openLocalGroup();
          else window.GameWorlds.open();
        }
      });
    });
    dom.journalContent.querySelectorAll("[data-planet-jump]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var pName = btn.getAttribute("data-planet-jump");
        closeAllModals();
        if (window.GameWorlds && typeof window.GameWorlds.open === "function"){
          window.GameWorlds.open(pName, "orbit");
        }
      });
    });
    var shipPcBtn = document.getElementById("st-open-ship-pc");
    if (shipPcBtn){
      shipPcBtn.addEventListener("click", function(){
        closeAllModals();
        if (window.GameShip && typeof window.GameShip.openFlightComputer === "function"){
          window.GameShip.openFlightComputer();
        }
      });
    }
    var rv = document.getElementById("st-replay-victory");
    if (rv) rv.addEventListener("click", function(){ closeAllModals(); showVictoryModal(); });
  }

  /* ==================== ENTIDADES 3D INTERACTIVAS EN EL MUNDO ==================== */
  var storyGroup = null;
  var storyEntities = []; // { id, type, label, x, y, z, radius, mesh, anim, onInteract }
  var storyBeacon = null;
  var activeEntity = null;

  function makeNPCMesh(tunicHex, accentHex){
    var g = new THREE.Group();
    var tunicMat = new THREE.MeshStandardMaterial({ color: tunicHex || 0x1a73e8, roughness: 0.62 });
    var capeMat = new THREE.MeshStandardMaterial({ color: accentHex || 0xf4c454, roughness: 0.5, metalness: 0.25 });
    var skinMat = new THREE.MeshStandardMaterial({ color: 0xd09b72, roughness: 0.6 });

    // Cuerpo y manto ceremonial
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.22, 10), tunicMat);
    body.position.y = 0.68; body.castShadow = true; g.add(body);

    var sash = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.36, 10), capeMat);
    sash.position.y = 1.02; g.add(sash);

    var head = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), skinMat);
    head.position.y = 1.50; head.castShadow = true; g.add(head);

    // Halo en el suelo
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.86, 24),
      new THREE.MeshBasicMaterial({ color: accentHex || 0x5eead4, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);

    // Marcador flotante sobre la cabeza
    var marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.20, 0),
      new THREE.MeshBasicMaterial({ color: accentHex || 0xf4c454 })
    );
    marker.position.y = 2.25;
    g.add(marker);

    return { group: g, marker: marker, ring: ring };
  }

  function makeRelicMesh(colorHex, style){
    var g = new THREE.Group();
    var ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4, metalness: 0.6 })
    );
    ped.position.y = 0.12; g.add(ped);

    var coreGroup = new THREE.Group();
    coreGroup.position.y = 1.35;
    var mat = new THREE.MeshStandardMaterial({
      color: colorHex || 0xf4c454,
      emissive: colorHex || 0xf4c454,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.88
    });

    if (style === "astrolabe"){
      var t1 = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 10, 24), mat);
      var t2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 10, 24), mat);
      t2.rotation.x = Math.PI / 2;
      var sp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshBasicMaterial({ color: 0x5eead4 }));
      coreGroup.add(t1, t2, sp);
    } else if (style === "pyramidion"){
      var py = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.68, 4), mat);
      coreGroup.add(py);
    } else if (style === "sundisc"){
      var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.10, 24), mat);
      disc.rotation.x = Math.PI / 2;
      coreGroup.add(disc);
    } else {
      var oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), mat);
      coreGroup.add(oct);
    }
    g.add(coreGroup);

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.98, 24),
      new THREE.MeshBasicMaterial({ color: colorHex || 0x5eead4, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);

    return { group: g, core: coreGroup, ring: ring };
  }

  function makeBrazierPuzzleMesh(lit){
    var g = new THREE.Group();
    var baseMat = new THREE.MeshStandardMaterial({ color: 0xcf8e34, roughness: 0.25, metalness: 0.85 });
    var col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 1.05, 12), baseMat);
    col.position.y = 0.52; col.castShadow = true; g.add(col);
    var bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.35, 0.42, 14), baseMat);
    bowl.position.y = 1.18; g.add(bowl);

    var flameCol = lit ? 0x00e5ff : 0x475569;
    var flame = new THREE.Mesh(
      new THREE.ConeGeometry(lit ? 0.45 : 0.24, lit ? 1.45 : 0.45, 10),
      new THREE.MeshBasicMaterial({ color: flameCol, transparent: true, opacity: lit ? 0.92 : 0.5 })
    );
    flame.position.y = lit ? 2.0 : 1.55;
    g.add(flame);

    if (lit){
      var pl = new THREE.PointLight(0x00e5ff, 6.5, 18, 1.5);
      pl.position.y = 2.2;
      g.add(pl);
    }

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.1, 24),
      new THREE.MeshBasicMaterial({ color: lit ? 0x5eead4 : 0xf4c454, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);

    return { group: g, flame: flame, ring: ring };
  }

  function spawnStoryEntity(def){
    var y = API.getCityGroundHeight(def.x, def.z);
    def.y = y;
    def.mesh.position.set(def.x, y, def.z);
    storyGroup.add(def.mesh);
    storyEntities.push(def);
  }

  function updateObjectiveBeacon(){
    if (!storyGroup) return;
    if (storyBeacon){
      storyGroup.remove(storyBeacon);
      storyBeacon = null;
    }
    var civ = API.getActiveCiv();
    var m = getMissionDescriptor();
    if (!civ || !m.target || m.civId !== civ.id) return;

    var y = API.getCityGroundHeight(m.target.x, m.target.z);
    var beamGeo = new THREE.CylinderGeometry(0.18, 0.55, 28, 12, 1, true);
    var beamMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    storyBeacon = new THREE.Mesh(beamGeo, beamMat);
    storyBeacon.position.set(m.target.x, y + 14, m.target.z);
    storyGroup.add(storyBeacon);
  }

  function clearStoryWorld(){
    var world = API.getCityWorldGroup();
    if (storyGroup && world){
      world.remove(storyGroup);
    }
    storyGroup = null;
    storyEntities = [];
    storyBeacon = null;
    activeEntity = null;
    if (dom.promptEl) dom.promptEl.classList.remove("show");
  }

  function rebuildStoryEntities(){
    clearStoryWorld();
    var civ = API.getActiveCiv();
    var world = API.getCityWorldGroup();
    if (!civ || !world) return;

    storyGroup = new THREE.Group();
    storyGroup.name = "HISTORIA_ENTITIES";
    world.add(storyGroup);

    if (civ.id === "atlantis") buildAtlantisStory();
    else if (civ.id === "egypt") buildEgyptStory();
    else if (civ.id === "inca") buildIncaStory();
    else if (ECHO_CIVS[civ.id]) buildEchoStory(civ.id);

    updateObjectiveBeacon();
  }

  /* ---------- ACTO I: LA ATLÁNTIDA ---------- */
  function buildAtlantisStory(){
    // PNJ 1: Timaeo
    var tim = makeNPCMesh(0x0284c7, 0x5eead4);
    spawnStoryEntity({
      id: "npc_timaeo", type: "npc", label: "Hablar con Timaeo, Guardián de los Anillos",
      x: 4.5, z: 59, radius: 5.5, mesh: tim.group, anim: tim,
      onInteract: function(){
        state.npcsMet.timaeo = true;
        if (state.step === "atl_talk_timaeo"){
          openDialogue({
            name: "Timaeo, Guardián de los Anillos",
            role: "La Atlántida · 9600 a.C.",
            portrait: "🔱",
            lines: [
              "¡Alto, forastera! Tu brazalete brilla con luz de oricalco... entonces eres la enviada del Archivo del Meridiano.",
              "Hace apenas una hora, emisarios encapuchados de la Orden del Eclipse extinguieron los tres Braseros de Resonancia que protegen el Sello de nuestra metrópolis.",
              "Enciende los tres braseros —en el Anillo de Bronce, el Anillo de Plata y el Manantial Cálido— para que el Astrolabio de Oricalco despierte en el Gran Templo de Poseidón."
            ],
            onFinish: function(){
              state.step = "atl_braziers";
              saveState();
              rebuildStoryEntities();
              updateHUD();
              showToast("Objetivo actualizado: Enciende los 3 Braseros de Resonancia", "🔥");
            }
          });
        } else if (state.step === "atl_braziers"){
          openDialogue({
            name: "Timaeo, Guardián de los Anillos",
            role: "La Atlántida · 9600 a.C.",
            portrait: "🔱",
            lines: [
              "Llevas " + countBraziers() + " de 3 braseros encendidos. Sigue el haz turquesa en el cielo: te guiará hasta el siguiente brasero apagado."
            ]
          });
        } else {
          openDialogue({
            name: "Timaeo, Guardián de los Anillos",
            role: "La Atlántida · 9600 a.C.",
            portrait: "🔱",
            lines: [
              "El fuego del oricalco vuelve a latir en los canales concéntricos. ¡Gracias, Elena! Que los vientos te lleven a salvo hacia Egipto."
            ]
          });
        }
      }
    });

    // 3 Braseros de Resonancia
    var brazierDefs = [
      { key: "b1", name: "Brasero del Anillo de Bronce", x: -7.5, z: 59 },
      { key: "b2", name: "Brasero del Anillo de Plata", x: 0, z: 40 },
      { key: "b3", name: "Brasero del Manantial Cálido", x: -10.5, z: -10.5 }
    ];
    brazierDefs.forEach(function(bd){
      var isLit = !!state.atlBraziers[bd.key];
      var bm = makeBrazierPuzzleMesh(isLit);
      spawnStoryEntity({
        id: "brazier_" + bd.key, type: "puzzle",
        label: isLit ? (bd.name + " (Encendido)") : ("Encender " + bd.name),
        x: bd.x, z: bd.z, radius: 5.2, mesh: bm.group, anim: bm,
        onInteract: function(){
          if (state.atlBraziers[bd.key]){
            showToast(bd.name + " ya arde con fuego de oricalco.", "🔥");
            return;
          }
          state.atlBraziers[bd.key] = true;
          if (state.step === "atl_talk_timaeo") state.step = "atl_braziers";
          playStorySFX("brazier");
          var cnt = countBraziers();
          if (cnt >= 3 && state.step === "atl_braziers"){
            state.step = "atl_relic";
            showToast("¡Los 3 Braseros arden! El Astrolabio de Oricalco espera en el Templo de Poseidón", "🔱");
          } else {
            showToast(bd.name + " encendido (" + cnt + "/3)", "🔥");
          }
          saveState();
          rebuildStoryEntities();
          updateHUD();
        }
      });
    });

    // Reliquia Acto I: Astrolabio de Oricalco (en atrio del Templo)
    if (!state.relics.atlantis){
      var astro = makeRelicMesh(0xff8c38, "astrolabe");
      spawnStoryEntity({
        id: "relic_atlantis", type: "relic",
        label: "Recoger Astrolabio de Oricalco",
        x: 0, z: 8.8, radius: 5.0, mesh: astro.group, anim: astro,
        onInteract: function(){
          if (countBraziers() < 3){
            showToast("El sello está cerrado: enciende primero los 3 Braseros de Resonancia (" + countBraziers() + "/3)", "🔒");
            return;
          }
          state.relics.atlantis = true;
          if (state.step === "atl_relic" || state.step === "atl_braziers") state.step = "atl_talk_clito";
          saveState();
          playStorySFX("relic");
          rebuildStoryEntities();
          updateHUD();
          showToast("¡Reliquia obtenida: Astrolabio de Oricalco! Habla con Clito en la escalinata", "🔱");
        }
      });
    }

    // PNJ 2: Clito, Suma Sacerdotisa
    var clito = makeNPCMesh(0x7c3aed, 0xf4c454);
    spawnStoryEntity({
      id: "npc_clito", type: "npc", label: "Hablar con Clito, Suma Sacerdotisa",
      x: -4.2, z: 16.5, radius: 5.5, mesh: clito.group, anim: clito,
      onInteract: function(){
        state.npcsMet.clito = true;
        if (!state.relics.atlantis){
          openDialogue({
            name: "Clito, Suma Sacerdotisa",
            role: "Gran Templo de Poseidón",
            portrait: "✨",
            lines: [
              "Bienvenida a la Acrópolis, Elena. El Astrolabio de Oricalco aguarda dentro del atrio, frente a la columna sagrada.",
              "Cuando los tres braseros ardan de nuevo, podrás tomarlo y descifraremos juntos la siguiente coordenada."
            ]
          });
        } else {
          openDialogue({
            name: "Clito, Suma Sacerdotisa",
            role: "Gran Templo de Poseidón",
            portrait: "✨",
            lines: [
              "¡Lo lograste! El Astrolabio vibra en tus manos y proyecta una línea de luz hacia el este, cruzando el mar hasta las grandes pirámides de caliza blanca.",
              "Vesper y la Orden del Eclipse se dirigen a Guiza en el año 2560 a.C. Busca allí al escriba Imhotep el Joven."
            ],
            choices: [
              {
                label: "🏺 Viajar a Antiguo Egipto (Acto II) →",
                primary: true,
                action: function(){
                  if (state.act < 2) state.act = 2;
                  if (state.step === "atl_talk_clito") state.step = "egy_talk_imhotep";
                  saveState();
                  travelToCiv("egypt");
                  showToast("Acto II iniciado: Guiza, Antiguo Egipto", "🏺");
                }
              },
              {
                label: "Seguir explorando La Atlántida",
                primary: false,
                action: function(){
                  if (state.act < 2) state.act = 2;
                  if (state.step === "atl_talk_clito") state.step = "egy_talk_imhotep";
                  saveState();
                  updateHUD();
                }
              }
            ]
          });
        }
      }
    });

    // Inscripción opcional: Tablilla de Critias
    if (!state.inscriptions.atl_tablet){
      var tab = makeRelicMesh(0x5eead4, "crystal");
      spawnStoryEntity({
        id: "ins_atl_tablet", type: "collectible",
        label: "Leer Tablilla de Critias (Inscripción)",
        x: 10.5, z: -10.5, radius: 4.8, mesh: tab.group, anim: tab,
        onInteract: function(){
          state.inscriptions.atl_tablet = true;
          saveState();
          playStorySFX("relic");
          rebuildStoryEntities();
          updateHUD();
          openDialogue({
            name: "Tablilla de Critias",
            role: "Inscripción descubierta · Guardada en el Diario",
            portrait: "📜",
            lines: [INSCRIPTION_INFO.atl_tablet.desc]
          });
        }
      });
    }
  }

  /* ---------- ACTO II: ANTIGUO EGIPTO ---------- */
  function buildEgyptStory(){
    // PNJ 1: Imhotep el Joven
    var imh = makeNPCMesh(0xd4a02c, 0x3b82f6);
    spawnStoryEntity({
      id: "npc_imhotep", type: "npc", label: "Hablar con Imhotep el Joven",
      x: 41, z: 16, radius: 5.5, mesh: imh.group, anim: imh,
      onInteract: function(){
        state.npcsMet.imhotep = true;
        if (state.act < 2) state.act = 2;
        if (!state.egySphinxSolved){
          openDialogue({
            name: "Imhotep el Joven, Escriba de Guiza",
            role: "Antiguo Egipto · 2560 a.C.",
            portrait: "🏺",
            lines: [
              "Que Ra ilumine tus pasos, viajera. Sabíamos que alguien vendría portando el metal ígneo de la isla occidental.",
              "Un extraño vestido de sombra intentó profanar el Piramidión de Electro en la Gran Pirámide de Keops, pero el sello de la Esfinge lo detuvo.",
              "Acércate a la Estela del Sueño entre las garras de la Gran Esfinge y responde al Juramento Estelar para abrir el acceso a la reliquia."
            ],
            onFinish: function(){
              if (state.step === "egy_talk_imhotep" || state.act === 2) state.step = "egy_sphinx_puzzle";
              saveState();
              rebuildStoryEntities();
              updateHUD();
              showToast("Objetivo: Resuelve el acertijo en la Estela del Sueño", "🦁");
            }
          });
        } else {
          openDialogue({
            name: "Imhotep el Joven, Escriba de Guiza",
            role: "Antiguo Egipto · 2560 a.C.",
            portrait: "🏺",
            lines: [
              "La Gran Esfinge ha reconocido tu sabiduría. Sube al portal ceremonial de la Gran Pirámide de Keops y lleva el Piramidión a Neferet en la Sala Hipóstila."
            ]
          });
        }
      }
    });

    // Puzzle Acto II: Estela del Sueño
    var stela = makeRelicMesh(state.egySphinxSolved ? 0x5eead4 : 0xf4c454, "crystal");
    spawnStoryEntity({
      id: "puzzle_sphinx", type: "puzzle",
      label: state.egySphinxSolved ? "Estela del Sueño (Activada)" : "Descifrar la Estela del Sueño",
      x: 33.5, z: 12, radius: 5.5, mesh: stela.group, anim: stela,
      onInteract: function(){
        if (state.egySphinxSolved){
          showToast("El Juramento de la Esfinge ya fue sellado.", "✨");
          return;
        }
        showSphinxPuzzleModal();
      }
    });

    // Reliquia Acto II: Piramidión de Electro
    if (!state.relics.egypt){
      var pyr = makeRelicMesh(0xf4c454, "pyramidion");
      spawnStoryEntity({
        id: "relic_egypt", type: "relic",
        label: "Recoger Piramidión de Electro",
        x: -14.5, z: -25, radius: 5.2, mesh: pyr.group, anim: pyr,
        onInteract: function(){
          if (!state.egySphinxSolved){
            showToast("Un campo solar protege el Piramidión: resuelve antes la Estela del Sueño en la Esfinge.", "🔒");
            return;
          }
          state.relics.egypt = true;
          state.step = "egy_talk_neferet";
          saveState();
          playStorySFX("relic");
          rebuildStoryEntities();
          updateHUD();
          showToast("¡Reliquia obtenida: Piramidión de Electro! Habla con Neferet en la Sala Hipóstila", "🏺");
        }
      });
    }

    // PNJ 2: Neferet
    var nef = makeNPCMesh(0xb72c22, 0xf4c454);
    spawnStoryEntity({
      id: "npc_neferet", type: "npc", label: "Hablar con Neferet, Sacerdotisa de Hathor",
      x: 37, z: -4, radius: 5.5, mesh: nef.group, anim: nef,
      onInteract: function(){
        state.npcsMet.neferet = true;
        if (!state.relics.egypt){
          openDialogue({
            name: "Neferet, Sacerdotisa de Hathor",
            role: "Sala Hipóstila · Guiza",
            portrait: "🌞",
            lines: [
              "Las columnas de esta sala guardan los nombres de las estrellas del sur. Tráeme el Piramidión de Electro de la Gran Pirámide y revelaremos el último destino."
            ]
          });
        } else {
          openDialogue({
            name: "Neferet, Sacerdotisa de Hathor",
            role: "Sala Hipóstila · Guiza",
            portrait: "🌞",
            lines: [
              "¡Contempla cómo brilla el electro! Los glifos ocultos señalan una ciudadela tallada entre las nubes, muy al oeste y al sur: Machu Picchu, en el Imperio Inca de 1470.",
              "Vesper ya aguarda en el observatorio solar del Intihuatana. Parte de inmediato y busca al Gran Amauta Amaru."
            ],
            choices: [
              {
                label: "🦙 Viajar a Machu Picchu (Acto III) →",
                primary: true,
                action: function(){
                  if (state.act < 3) state.act = 3;
                  if (state.step === "egy_talk_neferet") state.step = "inc_talk_amaru";
                  saveState();
                  travelToCiv("inca");
                  showToast("Acto III iniciado: Machu Picchu, Imperio Inca", "🦙");
                }
              },
              {
                label: "Seguir explorando Guiza",
                primary: false,
                action: function(){
                  if (state.act < 3) state.act = 3;
                  if (state.step === "egy_talk_neferet") state.step = "inc_talk_amaru";
                  saveState();
                  updateHUD();
                }
              }
            ]
          });
        }
      }
    });

    // Inscripción opcional: Papiro de Orión
    if (!state.inscriptions.egy_papyrus){
      var pap = makeRelicMesh(0x5eead4, "crystal");
      spawnStoryEntity({
        id: "ins_egy_papyrus", type: "collectible",
        label: "Leer Papiro de Orión (Inscripción)",
        x: 48, z: -16, radius: 5.0, mesh: pap.group, anim: pap,
        onInteract: function(){
          state.inscriptions.egy_papyrus = true;
          saveState();
          playStorySFX("relic");
          rebuildStoryEntities();
          updateHUD();
          openDialogue({
            name: "Papiro de Orión",
            role: "Inscripción descubierta · Guardada en el Diario",
            portrait: "📜",
            lines: [INSCRIPTION_INFO.egy_papyrus.desc]
          });
        }
      });
    }
  }

  /* ---------- ACTO III: MACHU PICCHU ---------- */
  function buildIncaStory(){
    // PNJ 1: Amaru
    var amaru = makeNPCMesh(0xb72c22, 0xf4c454);
    spawnStoryEntity({
      id: "npc_amaru", type: "npc", label: "Hablar con Amaru, Gran Amauta",
      x: 3.8, z: 29, radius: 5.5, mesh: amaru.group, anim: amaru,
      onInteract: function(){
        state.npcsMet.amaru = true;
        if (state.act < 3) state.act = 3;
        if (state.act >= 4){
          openDialogue({
            name: "Amaru, Gran Amauta",
            role: "Machu Picchu · 1470 d.C.",
            portrait: "🦙",
            lines: [
              "Inti vuelve a brillar sin sombras sobre los Andes gracias a ti, Elena. Las montañas recordarán tu nombre."
            ]
          });
          return;
        }
        openDialogue({
          name: "Amaru, Gran Amauta",
          role: "Machu Picchu · 1470 d.C.",
          portrait: "🦙",
          lines: [
            "¡Bienvenida a la llacta sagrada, Elena Valdés! Los cóndores anunciaron tu llegada desde el otro lado del tiempo.",
            "Una sombra llamada Vesper ha subido a la Pirámide del Intihuatana para desamarrar al Sol y quebrar el Primer Horizonte.",
            "Antes de subir, recupera el Quipu Estelar en los Andenes Agrícolas (al sur) y el Disco Solar de Inti junto al Torreón del Sol. Con ellos podrás alinear el Solsticio."
          ],
          onFinish: function(){
            if (state.step === "inc_talk_amaru" || state.act === 3){
              state.step = (state.incQuipuFound && state.incIntiFound) ? "inc_intihuatana" : "inc_collect_items";
            }
            saveState();
            rebuildStoryEntities();
            updateHUD();
            showToast("Objetivo: Recupera el Quipu Estelar y el Disco de Inti", "☀️");
          }
        });
      }
    });

    // Coleccionable de misión: Quipu Estelar en los Andenes
    if (!state.incQuipuFound){
      var quipu = makeRelicMesh(0x5eead4, "crystal");
      spawnStoryEntity({
        id: "item_quipu", type: "relic",
        label: "Recoger Quipu Estelar",
        x: 0, z: 46, radius: 5.0, mesh: quipu.group, anim: quipu,
        onInteract: function(){
          state.incQuipuFound = true;
          playStorySFX("relic");
          if (state.incQuipuFound && state.incIntiFound && state.step !== "victory"){
            state.step = "inc_intihuatana";
            showToast("¡Tienes ambos objetos! Sube al Altar del Intihuatana", "☀️");
          } else {
            showToast("Quipu Estelar recogido. Ahora busca el Disco Solar de Inti en el Torreón", "🧶");
          }
          saveState();
          rebuildStoryEntities();
          updateHUD();
        }
      });
    }

    // Reliquia Acto III: Disco Solar de Inti
    if (!state.incIntiFound){
      var inti = makeRelicMesh(0xf4c454, "sundisc");
      spawnStoryEntity({
        id: "relic_inca", type: "relic",
        label: "Recoger Disco Solar de Inti",
        x: 10.5, z: 0, radius: 5.2, mesh: inti.group, anim: inti,
        onInteract: function(){
          state.incIntiFound = true;
          state.relics.inca = true;
          playStorySFX("relic");
          if (state.incQuipuFound && state.incIntiFound && state.step !== "victory"){
            state.step = "inc_intihuatana";
            showToast("¡Disco Solar de Inti obtenido! Asciende al Intihuatana para el cierre", "☀️");
          } else {
            showToast("¡Reliquia obtenida: Disco Solar de Inti! Recoge el Quipu Estelar en los Andenes", "☀️");
          }
          saveState();
          rebuildStoryEntities();
          updateHUD();
        }
      });
    }

    // Antagonista: Vesper en la cima del Intihuatana (desaparece al ganar)
    if (state.act < 4){
      var vesp = makeNPCMesh(0x1e1b4b, 0xf28b82);
      spawnStoryEntity({
        id: "npc_vesper", type: "npc",
        label: "Confrontar a Vesper, Arconte del Eclipse",
        x: -14.8, z: -13.5, radius: 5.2, mesh: vesp.group, anim: vesp,
        onInteract: function(){
          state.npcsMet.vesper = true;
          openDialogue({
            name: "Vesper, Arconte del Eclipse",
            role: "Cima del Intihuatana",
            portrait: "🌑",
            lines: [
              "Llegas hasta la cima de las nubes, Elena Valdés. Admirable... pero inútil.",
              "La humanidad vive atrapada mirando hacia ruinas del pasado. Si desato el Sol en este altar, el Primer Horizonte caerá y el futuro será una página en blanco.",
              "¡Veamos si eres capaz de alinear los tres discos solares antes de que el eclipse nos alcance!"
            ],
            choices: [
              {
                label: "☀️ Activar el Altar del Intihuatana",
                primary: true,
                action: function(){
                  if (!state.incQuipuFound || !state.incIntiFound){
                    showToast("Necesitas el Quipu Estelar y el Disco de Inti antes de alinear el altar.", "🔒");
                  } else {
                    showIntihuatanaPuzzleModal();
                  }
                }
              },
              { label: "Retroceder un momento", primary: false }
            ]
          });
        }
      });
    }

    // Altar del Intihuatana (Puzzle Final)
    var altar = makeRelicMesh(state.incSolsticeSolved ? 0x5eead4 : 0xf4c454, "sundisc");
    spawnStoryEntity({
      id: "puzzle_intihuatana", type: "puzzle",
      label: state.incSolsticeSolved ? "Altar del Intihuatana (Solsticio Sellado)" : "Alinear Solsticio en el Intihuatana",
      x: -18, z: -11.5, radius: 5.4, mesh: altar.group, anim: altar,
      onInteract: function(){
        if (state.incSolsticeSolved){
          showVictoryModal();
          return;
        }
        if (!state.incQuipuFound || !state.incIntiFound){
          showToast("Trae primero el Quipu Estelar (Andenes) y el Disco Solar de Inti (Torreón).", "🔒");
          return;
        }
        showIntihuatanaPuzzleModal();
      }
    });

    // Inscripción opcional: Crónica de Pachacútec
    if (!state.inscriptions.inc_chronicle){
      var chr = makeRelicMesh(0x5eead4, "crystal");
      spawnStoryEntity({
        id: "ins_inc_chronicle", type: "collectible",
        label: "Leer Crónica de Pachacútec (Inscripción)",
        x: -18, z: 14, radius: 5.0, mesh: chr.group, anim: chr,
        onInteract: function(){
          state.inscriptions.inc_chronicle = true;
          saveState();
          playStorySFX("relic");
          rebuildStoryEntities();
          updateHUD();
          openDialogue({
            name: "Crónica de Pachacútec",
            role: "Inscripción descubierta · Guardada en el Diario",
            portrait: "📜",
            lines: [INSCRIPTION_INFO.inc_chronicle.desc]
          });
        }
      });
    }
  }

  /* ---------- ECOS HISTÓRICOS (OTRAS 8 CIVILIZACIONES) ---------- */
  function buildEchoStory(civId){
    var ec = ECHO_CIVS[civId];
    if (!ec) return;

    var npc = makeNPCMesh(ec.tunic, 0x5eead4);
    spawnStoryEntity({
      id: "echo_npc_" + civId, type: "npc",
      label: "Hablar con " + ec.npcName,
      x: ec.npcPos.x, z: ec.npcPos.z, radius: 5.5, mesh: npc.group, anim: npc,
      onInteract: function(){
        openDialogue({
          name: ec.npcName,
          role: ec.npcRole,
          portrait: ec.icon,
          lines: ec.dialogue
        });
      }
    });

    if (!state.echoes[civId]){
      var orb = makeRelicMesh(0x5eead4, "crystal");
      spawnStoryEntity({
        id: "echo_item_" + civId, type: "collectible",
        label: "Recoger Eco: " + ec.echoName,
        x: ec.echoPos.x, z: ec.echoPos.z, radius: 5.2, mesh: orb.group, anim: orb,
        onInteract: function(){
          state.echoes[civId] = true;
          saveState();
          playStorySFX("relic");
          rebuildStoryEntities();
          updateHUD();
          showToast("¡Eco Histórico registrado: " + ec.echoName + " (" + countEchoes() + "/8)!", ec.icon);
        }
      });
    }
  }

  /* ==================== ACTUALIZACIÓN DEL HUD ==================== */
  function updateHUD(){
    var m = getMissionDescriptor();
    var civ = API.getActiveCiv();

    dom.hudAct.textContent = m.actLabel;
    dom.hudTitle.textContent = m.title;
    dom.hudObj.textContent = m.desc;
    dom.statRelics.textContent = countRelics() + "/3";
    dom.statEchoes.textContent = countEchoes() + "/8";

    dom.globeAct.textContent = m.actLabel;
    dom.globeObj.textContent = m.title;

    // Mostrar botón rápido de viaje si el objetivo activo está en otra civilización o en el espacio (Acto IV–V)
    if (m.spaceTarget && !m.civId){
      dom.hudTravel.style.display = "block";
      dom.hudTravel.textContent = m.spaceTarget === "localgroup"
        ? "✨ Despegar al Grupo Local (Acto V)"
        : "🚀 Despegar a 45 Mundos (Acto IV)";
      dom.hudTravel.onclick = function(){
        if (window.GameShip && typeof window.GameShip.launchToSpace === "function"){
          window.GameShip.launchToSpace(m.spaceTarget);
        } else if (window.GameWorlds){
          if (m.spaceTarget === "localgroup") window.GameWorlds.openLocalGroup();
          else window.GameWorlds.open();
        }
      };
      dom.hudTracker.style.display = "none";
    } else if (m.civId && civ && civ.id !== m.civId){
      var targetCiv = getCivById(m.civId);
      dom.hudTravel.style.display = "block";
      dom.hudTravel.textContent = "✈️ Viajar a " + (targetCiv ? targetCiv.shortName : m.civId);
      dom.hudTravel.onclick = function(){ travelToCiv(m.civId); };
      dom.hudTracker.style.display = "none";
    } else if (m.target && civ && civ.id === m.civId){
      dom.hudTravel.style.display = "none";
      dom.hudTracker.style.display = "flex";
      dom.hudTargetLbl.textContent = m.target.label;
    } else {
      dom.hudTravel.style.display = "none";
      dom.hudTracker.style.display = "none";
    }
  }

  function updateTrackerArrow(){
    var civ = API.getActiveCiv();
    var m = getMissionDescriptor();
    if (!civ || !m.target || m.civId !== civ.id) return;

    var ps = API.playerState;
    var dx = m.target.x - ps.x;
    var dz = m.target.z - ps.z;
    var dist = Math.hypot(dx, dz);
    dom.hudDist.textContent = Math.round(dist) + " m";

    // Ángulo relativo al rumbo del jugador (forward = (-sin(yaw), -cos(yaw)))
    var targetAngle = Math.atan2(dx, -dz); // 0 = Norte (-Z), +PI/2 = Este (+X)
    var playerHeading = -ps.yaw; // 0 = Norte (-Z), +PI/2 = Este (+X)
    var rel = targetAngle - playerHeading;
    var deg = rel * (180 / Math.PI);
    dom.hudArrow.style.transform = "rotate(" + Math.round(deg) + "deg)";
  }

  /* ==================== EVENTOS DE UI Y TECLADO ==================== */
  function bindUIEvents(){
    dom.btnNew.addEventListener("click", function(){
      state = cloneDefault();
      state.started = true;
      state.mode = "campaign";
      saveState();
      dom.titleEl.classList.add("hidden");
      updateHUD();
      showPrologueModal();
    });

    dom.btnContinue.addEventListener("click", function(){
      dom.titleEl.classList.add("hidden");
      var m = getMissionDescriptor();
      if (m.spaceTarget && !m.civId){
        if (window.GameShip && typeof window.GameShip.openFlightComputer === "function"){
          window.GameShip.openFlightComputer();
        } else if (window.GameWorlds){
          if (m.spaceTarget === "localgroup") window.GameWorlds.openLocalGroup();
          else window.GameWorlds.open();
        }
      } else {
        travelToCiv(m.civId || "atlantis");
      }
      showToast("Partida reanudada: " + m.title, "🧭");
    });

    if (dom.btnSpace){
      dom.btnSpace.addEventListener("click", function(){
        state.started = true;
        saveState();
        dom.titleEl.classList.add("hidden");
        updateHUD();
        if (window.GameShip && typeof window.GameShip.openFlightComputer === "function"){
          window.GameShip.openFlightComputer();
        } else if (window.GameWorlds){
          window.GameWorlds.open();
        }
      });
    }

    dom.btnFree.addEventListener("click", function(){
      state.started = true;
      state.mode = "free";
      saveState();
      dom.titleEl.classList.add("hidden");
      updateHUD();
    });

    dom.globeGo.addEventListener("click", function(){
      var m = getMissionDescriptor();
      if (!state.prologueSeen){
        showPrologueModal();
      } else if (m.spaceTarget && !m.civId){
        if (window.GameShip && typeof window.GameShip.launchToSpace === "function"){
          window.GameShip.launchToSpace(m.spaceTarget);
        } else if (window.GameWorlds){
          if (m.spaceTarget === "localgroup") window.GameWorlds.openLocalGroup();
          else window.GameWorlds.open();
        }
      } else {
        travelToCiv(m.civId || "atlantis");
      }
    });

    dom.globeJournal.addEventListener("click", function(){ openJournal(); });
    document.getElementById("st-hud-journal").addEventListener("click", function(){ openJournal(); });
    document.getElementById("st-hud-toggle").addEventListener("click", function(){
      dom.hud.classList.toggle("collapsed");
      this.textContent = dom.hud.classList.contains("collapsed") ? "+" : "−";
    });

    dom.promptBtn.addEventListener("click", function(){
      if (activeEntity && typeof activeEntity.onInteract === "function"){
        activeEntity.onInteract();
      }
    });

    document.getElementById("st-journal-close").addEventListener("click", closeAllModals);
    dom.journalOverlay.querySelectorAll(".st-tab").forEach(function(tab){
      tab.addEventListener("click", function(){
        currentJournalTab = tab.getAttribute("data-tab");
        renderJournal();
      });
    });

    // Teclas globales: J para Diario, Escape para cerrar modales de historia
    document.addEventListener("keydown", function(e){
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea") return;

      var k = e.key.toLowerCase();
      if (k === "escape" && storyModalOpen){
        e.stopImmediatePropagation();
        closeAllModals();
        return;
      }
      if (k === "j" && dom.titleEl.classList.contains("hidden")){
        if (window.GameWorlds && window.GameWorlds.isOpen && window.GameWorlds.isOpen()) return;
        if (window.GameShip && ((window.GameShip.isFlying && window.GameShip.isFlying()) || (window.GameShip.isModalOpen && window.GameShip.isModalOpen()))) return;
        if (dom.journalOverlay.classList.contains("show")){
          closeAllModals();
        } else if (!storyModalOpen){
          openJournal();
        }
      }
    }, true);
  }

  /* ==================== HOOKS DE GAMEAPI ==================== */
  API.on("onCityEnter", function(civ){
    if (dom.titleEl) dom.titleEl.classList.add("hidden");
    rebuildStoryEntities();
    updateHUD();
  });

  API.on("onCityExit", function(){
    clearStoryWorld();
    updateHUD();
  });

  API.on("onInteract", function(){
    if (storyModalOpen) return true;
    if (activeEntity && typeof activeEntity.onInteract === "function"){
      activeEntity.onInteract();
      return true; // Consumir tecla E para que no abra el modal genérico de POI
    }
    return false;
  });

  var saveAccum = 0;
  API.on("onTick", function(dt, elapsed, mode){
    if (mode !== "city") return;

    if (!API.paused){
      state.playTimeSec += dt;
      saveAccum += dt;
      if (saveAccum > 15){
        saveAccum = 0;
        saveState();
      }
    }

    var ps = API.playerState;
    var nearest = null;
    var minD = Infinity;

    for (var i = 0; i < storyEntities.length; i++){
      var ent = storyEntities[i];
      var d = Math.hypot(ent.x - ps.x, ent.z - ps.z);

      // Animaciones 3D
      if (ent.anim){
        if (ent.anim.marker){
          ent.anim.marker.rotation.y += dt * 2.2;
          ent.anim.marker.position.y = 2.25 + Math.sin(elapsed * 3.0 + i) * 0.14;
          // Mirar hacia el jugador si está cerca
          if (d < 10){
            ent.mesh.rotation.y = Math.atan2(ps.x - ent.x, ps.z - ent.z);
          }
        }
        if (ent.anim.core){
          ent.anim.core.rotation.y += dt * 1.9;
          ent.anim.core.position.y = 1.35 + Math.sin(elapsed * 2.6 + i) * 0.15;
        }
        if (ent.anim.flame){
          ent.anim.flame.scale.y = 0.88 + Math.sin(elapsed * 11 + i) * 0.18;
        }
        if (ent.anim.ring){
          var sc = 1 + Math.sin(elapsed * 3.2 + i) * 0.08;
          ent.anim.ring.scale.set(sc, sc, 1);
        }
      }

      if (d < ent.radius && d < minD){
        minD = d;
        nearest = ent;
      }
    }

    if (storyBeacon){
      storyBeacon.material.opacity = 0.16 + Math.sin(elapsed * 2.5) * 0.07;
    }

    activeEntity = nearest;
    if (nearest && !API.paused && API.getCityPlayMode() !== "tour"){
      dom.promptText.textContent = nearest.label;
      dom.promptEl.classList.add("show");
    } else {
      dom.promptEl.classList.remove("show");
    }

    updateTrackerArrow();
  });

  /* ==================== API PÚBLICA window.GameStory ==================== */
  window.GameStory = {
    getProgress: function(){
      return {
        act: state.act,
        step: state.step,
        relics: countRelics(),
        totalRelics: 3,
        echoes: countEchoes(),
        totalEchoes: 8,
        inscriptions: countInscriptions(),
        totalInscriptions: 3,
        completed: state.act >= 4,
        percent: Math.round(((countRelics() * 25) + (state.act >= 4 ? 25 : 0)))
      };
    },
    resetSave: function(){
      state = cloneDefault();
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      if (window.GameWorlds && typeof window.GameWorlds.resetSave === "function"){
        try { window.GameWorlds.resetSave(); } catch (e) {}
      }
      updateTitleButtons();
      rebuildStoryEntities();
      updateHUD();
      showToast("Progreso de historia reiniciado.", "🔄");
    },
    refreshHUD: function(){
      updateHUD();
    },
    openJournal: function(tab){
      openJournal(tab);
    },
    startCampaign: function(){
      dom.titleEl.classList.add("hidden");
      if (!state.prologueSeen){
        showPrologueModal();
      } else {
        var m = getMissionDescriptor();
        travelToCiv(m.civId || "atlantis");
      }
    },
    getState: function(){
      return JSON.parse(JSON.stringify(state));
    }
  };

  /* ==================== INICIALIZACIÓN ==================== */
  injectStyles();
  buildUI();
  updateHUD();
})();

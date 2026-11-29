// ============================================================================
//  Moteur de rendu : WebGLRenderer (ombres douces, tone mapping ACES), scène,
//  caméra, gestion du redimensionnement et des niveaux de qualité.
//  En qualité élevée, un léger halo (bloom) fait rayonner projecteurs, écrans
//  et panneaux LED ; il est plus discret en journée.
// ============================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

/** Qualité par défaut : Ultra (HD) sur ordinateur, Élevée sur mobile et tablette. */
export function defaultQuality() {
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  return mobile ? 'high' : 'ultra';
}
const HI = (q) => q === 'high' || q === 'ultra';

/** Étalonnage « retransmission sportive » : contraste, saturation, légère teinte et vignettage. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, contrast: { value: 1.08 }, saturation: { value: 1.12 }, tint: { value: new THREE.Vector3(1.0, 1.0, 1.0) }, vignette: { value: 0.28 }, time: { value: 0 }, texel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) }, sharpen: { value: 0.35 }, ca: { value: 0.0012 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; uniform vec3 tint; uniform float vignette; uniform float time; uniform vec2 texel; uniform float sharpen; uniform float ca;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // netteté (masque flou) : détails des visages, du grillage et des textures plus nets
      vec3 blur = (texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb
                 + texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb) * 0.25;
      vec3 base = c.rgb + (c.rgb - blur) * sharpen;
      // très légère aberration chromatique sur les bords (objectif de caméra)
      vec2 dc = (vUv - 0.5) * ca * dot(vUv - 0.5, vUv - 0.5) * 8.0;
      base.r = mix(base.r, texture2D(tDiffuse, vUv + dc).r, 0.6);
      base.b = mix(base.b, texture2D(tDiffuse, vUv - dc).b, 0.6);
      vec3 col = max(base, 0.0) * tint;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, saturation);
      // courbe en S douce (contraste façon pellicule) plutôt qu'un contraste linéaire
      vec3 s = col * col * (3.0 - 2.0 * col);
      col = mix(col, s, (contrast - 1.0) * 2.5);
      // ombres légèrement froides, hautes lumières légèrement chaudes (rendu caméra)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += (1.0 - lum) * vec3(-0.006, 0.0, 0.012) + lum * vec3(0.01, 0.004, -0.008);
      // grain très léger
      float n = fract(sin(dot(vUv * 1000.0 + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      col += n * 0.012;
      vec2 d = vUv - 0.5;
      col *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};
const GRADE = {
  day: { contrast: 1.09, saturation: 1.05, tint: [1.02, 1.0, 0.97], vignette: 0.2 },
  sunset: { contrast: 1.08, saturation: 1.05, tint: [1.04, 0.99, 0.93], vignette: 0.3 },
  night: { contrast: 1.08, saturation: 1.0, tint: [0.97, 0.99, 1.04], vignette: 0.32 },
};
import { buildArena } from './Arena.js';

const BLOOM = { night: { strength: 0.45, threshold: 0.8 }, day: { strength: 0.14, threshold: 0.92 }, sunset: { strength: 0.34, threshold: 0.82 } };

export class Renderer3D {
  constructor(canvas, { quality = 'high' } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 500);
    this.camera.position.set(0, 7.5, 17.5);
    this.camera.lookAt(0, 0.4, -0.5);

    this.quality = quality;
    this.arena = buildArena(this.scene, this.renderer, quality);
    this.arena.onAmbiance = (name) => this.applyBloom(name);
    this.composer = null;
    this.applyPixelRatio();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Chaîne de post-traitement (qualité élevée uniquement), créée à la demande. */
  ensureComposer() {
    if (!HI(this.quality)) return null;
    if (this.composer) return this.composer;
    const ultra = this.quality === 'ultra';
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    // cible multi-échantillonnée : on garde l'anticrénelage malgré le post-traitement (8x en HD)
    const samples = ultra ? Math.min(8, this.renderer.capabilities.maxSamples || 4) : 4;
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
    const c = new EffectComposer(this.renderer, target);
    c.addPass(new RenderPass(this.scene, this.camera));
    // occlusion ambiante : ombres douces dans les recoins (pieds au sol, angles, dessous des bancs)
    try {
      this.ao = new GTAOPass(this.scene, this.camera, size.x, size.y);
      this.ao.output = GTAOPass.OUTPUT.Default;
      this.ao.blendIntensity = 0.85;
      this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: ultra ? 16 : 12 });
      this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      // la passe d'occlusion ignore la découpe (alpha-test) des feuilles, du grillage, du filet :
      // on masque ces objets pendant cette passe, sinon leurs cartes pleines créent des ombres fantômes
      const ao = this.ao, scene = this.scene;
      let cut = [], frame = 0;
      const orig = ao.render.bind(ao);
      ao.render = (...args) => {
        if (frame++ % 90 === 0) {
          cut = [];
          scene.traverse((o) => {
            const m = o.material;
            if (!m) return;
            const ms = Array.isArray(m) ? m : [m];
            if (ms.some((x) => x.alphaTest > 0 || x.transparent || x.transmission > 0)) cut.push(o);
          });
        }
        const vis = cut.map((o) => o.visible);
        for (const o of cut) o.visible = false;
        orig(...args);
        cut.forEach((o, i) => { o.visible = vis[i]; });
      };
      c.addPass(this.ao);
    } catch (e) { console.warn('GTAO indisponible', e); }
    // HD : profondeur de champ pendant les cinématiques (le personnage net, le décor adouci)
    if (ultra) {
      try {
        this.bokeh = new BokehPass(this.scene, this.camera, { focus: 4, aperture: 0.004, maxblur: 0.006 });
        this.bokeh.enabled = false;
        c.addPass(this.bokeh);
      } catch (e) { console.warn('Profondeur de champ indisponible', e); this.bokeh = null; }
    } else this.bokeh = null;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.4, 0.5, 0.85);
    c.addPass(this.bloom);
    c.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.grade.uniforms.texel.value.set(1 / size.x, 1 / size.y);
    c.addPass(this.grade);
    this.composer = c;
    this.applyBloom(this.arena.ambiance);
    return c;
  }

  applyBloom(name) {
    if (!this.bloom) return;
    const b = BLOOM[name] || BLOOM.night;
    this.bloom.strength = b.strength;
    this.bloom.threshold = b.threshold;
    const g = GRADE[name] || GRADE.night;
    if (this.grade) {
      const u = this.grade.uniforms;
      u.contrast.value = g.contrast; u.saturation.value = g.saturation; u.vignette.value = g.vignette; u.tint.value.set(...g.tint);
    }
  }

  applyPixelRatio() {
    const dpr = devicePixelRatio || 1;
    // HD : rendu au moins 1,5 fois plus fin que l'écran (sur-échantillonnage), jusqu'à 2,25 sur écran Retina
    const pr = this.quality === 'ultra' ? Math.min(Math.max(dpr, 1.5), 2.25) : Math.min(dpr, this.quality === 'high' ? 2 : 1.25);
    this.prMax = pr;
    this.renderer.setPixelRatio(Math.max(1, Math.min(pr, this.prDyn ?? pr)));
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.resize();
  }

  setQuality(q) {
    if (q === this.quality) return;
    // la chaîne de post-traitement dépend du niveau (échantillons, profondeur de champ) : on la refait
    if (this.composer) { this.composer.dispose?.(); this.composer = null; this.grade = null; this.bloom = null; this.ao = null; this.bokeh = null; }
    this.quality = q;
    this.arena.setGlassQuality(q);
    this.applyPixelRatio();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    if (this.grade) { const pr = this.renderer.getPixelRatio(); this.grade.uniforms.texel.value.set(1 / (w * pr), 1 / (h * pr)); }
    this.camera.aspect = w / h;
    // en portrait (mobile), on élargit le champ pour garder le court entier
    this.camera.fov = this.camera.aspect < 1 ? 70 : this.camera.aspect < 1.4 ? 54 : 46;
    this.camera.userData.baseFov = this.camera.fov;
    this.camera.updateProjectionMatrix();
  }

  /** Vent : les feuillages (arbres, palmiers, haies) se balancent doucement. */
  windPatch() {
    const W = this.wind || (this.wind = { value: 0 });
    this.scene.traverse((o) => {
      const m = o.material;
      if (!m || m.name !== 'foliage' || m.userData.wind) return;
      m.userData.wind = true;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uWind = W;
        sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float wph = 0.0;
          #ifdef USE_INSTANCING
            wph = float(gl_InstanceID) * 1.37;
          #endif
          float wh = clamp(position.y, 0.0, 6.0);
          transformed.x += sin(uWind * 1.3 + wph + position.z * 0.4) * 0.018 * wh;
          transformed.z += sin(uWind * 1.05 + wph * 1.7 + position.x * 0.4) * 0.012 * wh;
          transformed += normal * sin(uWind * 6.0 + position.x * 9.0 + position.y * 7.0 + wph) * 0.012;`);
      };
      m.needsUpdate = true;
    });
  }

  /** Mise au point de la caméra (cinématiques) : distance en mètres ; à rappeler à chaque image. */
  setFocus(dist) { this._focus = dist; this._focusT = performance.now(); }

  /** Textures nettes même vues de biais : filtrage anisotrope maximal partout (HD). */
  sharpenTextures() {
    const max = this.renderer.capabilities.getMaxAnisotropy();
    this.scene.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        if (m.userData.aniso === max) continue;
        m.userData.aniso = max;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap', 'aoMap']) {
          const t = m[k];
          if (t && t.anisotropy < max) { t.anisotropy = max; t.needsUpdate = true; }
        }
      }
    });
  }

  /** HD : si la machine ne suit pas (moins de ~40 images/s), on baisse la finesse par paliers ; on la remonte ensuite. */
  adaptResolution(dt) {
    if (this.quality !== 'ultra') return;
    // temps réel entre deux images (la boucle de jeu plafonne dt, on ne s'y fie pas)
    const now = performance.now(), real = this._lastT ? (now - this._lastT) / 1000 : 0;
    this._lastT = now;
    if (!(real > 0) || real > 1) return;
    dt = real;
    this._fps = this._fps || { acc: 0, n: 0, t: 0 };
    const F = this._fps; F.acc += dt; F.n++; F.t += dt;
    if (F.t < 3) return;
    const avg = F.acc / F.n; F.acc = 0; F.n = 0; F.t = 0;
    const cur = this.renderer.getPixelRatio();
    let next = cur;
    if (avg > 1 / 40 && cur > 1) next = Math.max(1, cur - 0.25);
    else if (avg < 1 / 57 && cur < this.prMax) next = Math.min(this.prMax, cur + 0.25);
    if (next !== cur) { this.prDyn = next; this.renderer.setPixelRatio(next); this.composer?.setPixelRatio(next); this.resize(); }
  }

  render(dt = 1 / 60) {
    this.adaptResolution(dt);
    this.arena.updateWallFade(this.camera.position, dt);
    this.arena.update(dt);
    const c = this.ensureComposer();
    this._windT = (this._windT || 0) - 1; if (this._windT <= 0) { this._windT = 120; this.windPatch(); if (HI(this.quality)) this.sharpenTextures(); }
    if (this.bokeh) {
      const on = this._focus && performance.now() - (this._focusT || 0) < 150;
      this.bokeh.enabled = !!on;
      if (on) this.bokeh.uniforms.focus.value = this._focus;
    }
    if (this.wind) this.wind.value += dt;
    if (c) { if (this.grade) this.grade.uniforms.time.value = (this.grade.uniforms.time.value + dt * 7.3) % 100; c.render(dt); }
    else this.renderer.render(this.scene, this.camera);
  }
}

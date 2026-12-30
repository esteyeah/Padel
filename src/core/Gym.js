// ============================================================================
//  Salle de musculation du club-house : trois exercices jouables.
//   press     développé aux haltères : appuyer quand le curseur est dans le vert
//             (10 répétitions, la zone rétrécit avec la fatigue)            -> Force
//   treadmill tapis de course : alterner deux touches pour tenir l'allure
//             (25 s dans la bonne plage de vitesse)                          -> Endurance
//   rope      corde à sauter : sauter en rythme, de plus en plus vite (20)  -> Vitesse
// ============================================================================
import * as THREE from 'three';

export const GYM = {
  press: { label: 'Développé aux haltères', attr: 'strength', attrLabel: 'Force', max: 10 },
  treadmill: { label: 'Tapis de course', attr: 'stamina', attrLabel: 'Endurance', max: 100 },
  rope: { label: 'Corde à sauter', attr: 'speed', attrLabel: 'Vitesse', max: 20 },
};

export class GymExercise {
  /**
   * @param g     Game (promenade en cours)
   * @param kind  'press' | 'treadmill' | 'rope'
   * @param o     { x, z, y, yaw, cam:[x,y,z], look:[x,y,z], onEnd(score, max) }
   */
  constructor(g, kind, o) {
    Object.assign(this, { g, kind, o });
    this.me = g.players[0];
    this.def = GYM[kind];
    this.t = 0; this.score = 0; this.done = 0; this.phase = 'intro'; this.wait = 1.6;
    this.group = new THREE.Group(); g.scene.add(this.group);
    const black = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.4, metalness: 0.4 });
    if (kind === 'press') {
      // deux haltères dans les mains
      this.bells = [];
      for (const right of [false, true]) {
        const d = new THREE.Group();
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xb0b8c0, metalness: 0.9, roughness: 0.25 })); bar.rotation.z = Math.PI / 2; d.add(bar);
        for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 14), black); p.rotation.z = Math.PI / 2; p.position.x = sx * 0.09; d.add(p); }
        d.rotation.z = Math.PI / 2; this.me.avatar.hold(d, right); this.bells.push(d);
      }
    }
    if (kind === 'rope') {
      this.rope = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.6 }));
      this.rope.frustumCulled = false; this.rope.castShadow = true;
      this.group.add(this.rope);
    }
    this.me.avatar.racket.visible = false;
    this.place();
    g.hud.banner(this.def.label.toUpperCase(), { press: 'Appuie quand le curseur est dans le vert', treadmill: 'Alterne vite les deux touches pour tenir l\'allure', rope: 'Saute en rythme quand le curseur arrive dans le vert' }[kind], 2.2);
    // réglages propres à chaque exercice
    this.period = kind === 'press' ? 1.15 : 0.62;
    this.zone = [0.8, 0.96];
    this.speed = 0; this.inBand = 0; this.lastKey = null;
  }

  place() {
    const o = this.o;
    this.me.pos.set(o.x, 0, o.z);
    this.me.avatar.root.position.set(o.x, o.y || 0, o.z);
  }

  key() {
    const L = this.g.input.padType === 'keyboard';
    return { A: L ? 'K' : 'A', B: L ? 'L' : 'B' };
  }

  update(dt, inp) {
    const g = this.g, K = this.key();
    this.t += dt;
    if (this.wait > 0) { this.wait -= dt; this.animate(dt); this.camera(dt); return; }
    if (this.phase === 'intro') { this.phase = 'play'; this.cycle = 0; }
    if (this.phase === 'end') { this.animate(dt); this.camera(dt); return; }
    if (this.kind === 'press' || this.kind === 'rope') {
      // curseur qui avance ; il faut appuyer quand il est dans la zone verte
      this.cycle += dt / this.period;
      const v = this.cycle % 1;
      const z0 = this.kind === 'press' ? Math.min(0.88, 0.8 + this.done * 0.008) : 0.8;
      const z1 = this.kind === 'press' ? Math.max(z0 + 0.06, 0.96 - this.done * 0.006) : 0.95;
      g.hud.setPower(v, `${this.def.label} · ${this.done}/${this.def.max} · réussis ${this.score} · ${K.A} dans le vert`, true, { zone: [z0, z1], keep: true });
      const press = inp.pressed.A;
      const lap = Math.floor(this.cycle);
      if (press && this.lapUsed !== lap) {
        this.lapUsed = lap;
        const ok = v >= z0 && v <= z1;
        if (ok) { this.score++; this.anim = 0.01; g.sfx?.hit?.(8, { type: 'drive' }); } else { this.fail = 0.5; g.sfx?.net?.(); }
        this.done++;
        if (this.kind === 'rope') this.period = Math.max(0.36, this.period - 0.012);
      } else if (this.kind === 'rope' && this.lastLap !== undefined && lap > this.lastLap && this.lapUsed !== this.lastLap) {
        // corde ratée (pas de saut) : elle bute dans les pieds
        this.done++; this.fail = 0.5;
      }
      this.lastLap = lap;
      if (this.done >= this.def.max) this.finish();
    } else if (this.kind === 'treadmill') {
      // chaque appui alterné A / B fait accélérer ; sans appui, on ralentit
      for (const b of ['A', 'B']) if (inp.pressed[b]) { if (this.lastKey !== b) this.speed = Math.min(1, this.speed + 0.085); else this.speed = Math.max(0, this.speed - 0.04); this.lastKey = b; }
      this.speed = Math.max(0, this.speed - dt * 0.22);
      const lo = 0.55, hi = 0.85;
      if (this.speed >= lo && this.speed <= hi) this.inBand += dt;
      const left = Math.max(0, 25 - (this.t - 1.6));
      const kmh = (this.speed * 18).toFixed(1).replace('.', ',');
      g.hud.setPower(this.speed, `Tapis · ${kmh} km/h · tiens l'allure (vert) · ${Math.ceil(left)} s · ${K.A} / ${K.B} en alternance`, true, { zone: [lo, hi], keep: true });
      this.score = Math.round((this.inBand / 25) * 100);
      if (left <= 0) this.finish();
    }
    this.animate(dt);
    this.camera(dt);
  }

  finish() {
    this.phase = 'end';
    this.g.hud.setPower(null);
    this.wait = 0;
    const max = this.def.max;
    setTimeout(() => { this.dispose(); this.o.onEnd?.(this.score, max); }, 1200);
  }

  animate(dt) {
    const A = this.me.avatar, o = this.o;
    if (this.anim != null) { this.anim += dt; if (this.anim > 0.7) this.anim = null; }
    if (this.fail > 0) this.fail -= dt;
    let speed = 0, pose = null, y = o.y || 0, bouleK = 0;
    if (this.kind === 'press') {
      // bras qui poussent les haltères au-dessus de la tête
      const u = this.anim != null ? Math.sin(Math.min(1, this.anim / 0.7) * Math.PI) : 0;
      pose = 'press'; bouleK = u - (this.fail > 0 ? 0.2 : 0);
    } else if (this.kind === 'treadmill') {
      speed = this.speed * 4.6; y = (o.y || 0);
    } else if (this.kind === 'rope') {
      const v = (this.cycle || 0) % 1;
      const jumpK = Math.max(0, Math.sin(Math.min(1, Math.max(0, (v - 0.78) / 0.3)) * Math.PI));
      y += jumpK * 0.16;
      pose = 'rope';
    }
    A.root.position.set(o.x, y, o.z);
    A.animate(dt, { speed, fwd: speed, side: 0, yaw: o.yaw, look: 0, ready: false, armed: null, swing: null, casual: true, pose, bouleK });
    if (this.rope) this.swingRope(A, o);
  }

  /** La corde part d'une main, passe sous les pieds au moment du saut et revient à l'autre main. */
  swingRope(A, o) {
    A.root.updateMatrixWorld(true);
    const a = A.rHold.getWorldPosition(new THREE.Vector3()), b = A.lHold.getWorldPosition(new THREE.Vector3());
    const an = ((this.cycle || 0) % 1 - 0.93) * Math.PI * 2 + Math.PI, up = Math.cos(an), fw = Math.sin(an) * 0.85;
    const R = ((a.y + b.y) / 2 - (o.y || 0)) * (up > 0 ? 1.12 : 0.985), out = new THREE.Vector3().subVectors(b, a).setY(0).normalize(), pts = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28, k = Math.sin(t * Math.PI) ** 0.62, p = a.clone().lerp(b, t).addScaledVector(out, -Math.sin(t * Math.PI * 2) * 0.09);
      p.y += up * R * k; p.x += Math.sin(o.yaw) * fw * R * k; p.z += Math.cos(o.yaw) * fw * R * k; pts.push(p);
    }
    this.rope.geometry.dispose(); this.rope.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.006, 5);
  }

  camera(dt) {
    const cam = this.g.cameraRig.camera, o = this.o;
    cam.position.set(...o.cam); cam.lookAt(...o.look);
  }

  dispose() {
    this.g.scene.remove(this.group);
    for (const b of this.bells || []) b.removeFromParent();
    this.g.hud.setPower(null);
  }
}

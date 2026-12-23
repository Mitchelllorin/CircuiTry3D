/**
 * The five parts that are not real parts, and what each one can do.
 *
 *   flux capacitor            time      a clock runs backwards, and so does the dance
 *   continuum transfunctioner nobody    every other part on the board joins in
 *                             knows
 *   warp drive                speed     stretches, jumps to warp, drops back in
 *   dilithium crystal         regrows   shatters, orbits itself, recrystallises
 *   nova core                 gravity   planets circle it and the whole board floats
 *
 * The powers are pictures and nothing else. They never write a component's
 * position, properties or any run result: F.U.S.E. records hold real runs only.
 *
 * Shapes match src/components/circuit/Component3DLibrary.ts, which draws the
 * same parts in the Arena.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    (typeof window !== 'undefined' ? window : globalThis).NoveltyParts = api;
})(this, function () {
    'use strict';

    const TAU = Math.PI * 2;
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

    const PARTS = {
        'flux-capacitor': { label: 'Flux Capacitor', ref: 'FC', reading: '1.21 GW', color: '#7df9ff', power: 'time' },
        'continuum-transfunctioner': { label: 'Continuum Transfunctioner', ref: 'CT', reading: '?', color: '#7ef9a0', power: 'transfunction' },
        'warp-drive': { label: 'Warp Drive', ref: 'WD', reading: 'WARP 9.9', color: '#8ff6ff', power: 'warp' },
        'dilithium-crystal': { label: 'Dilithium Crystal', ref: 'DL', reading: 'INTEGRITY 100%', color: '#ff9de0', power: 'recrystallise' },
        'nova-core': { label: 'Nova Core', ref: 'NV', reading: '1.4 SUNS', color: '#ffc46b', power: 'gravity' },
    };
    const isNovelty = (type) => Object.prototype.hasOwnProperty.call(PARTS, type);
    const powerOf = (type) => (isNovelty(type) ? PARTS[type].power : null);

    /** Builds the Build-board model. The flux capacitor already has its own. */
    function buildMesh(THREE, type, group, isMobile) {
        const seg = isMobile ? 14 : 24;
        const metal = (c, r) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.85, roughness: r == null ? 0.3 : r });
        const lit = (c, k) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.25), emissive: c, emissiveIntensity: k == null ? 0.7 : k, metalness: 0.1, roughness: 0.3 });
        const dark = new THREE.MeshStandardMaterial({ color: 0x15181f, metalness: 0.35, roughness: 0.38 });
        const add = (geo, mat, x, y, z, rx, ry, rz) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x || 0, y || 0, z || 0);
            m.rotation.set(rx || 0, ry || 0, rz || 0);
            group.add(m);
            return m;
        };
        const cyl = (r, h, r2) => new THREE.CylinderGeometry(r2 == null ? r : r2, r, h, seg);

        if (type === 'continuum-transfunctioner') {
            const glow = lit(0x2fe86a, 0.75);
            add(new THREE.BoxGeometry(0.72, 0.72, 0.72), dark);
            for (let i = 0; i < 4; i++) {
                const a = i * Math.PI / 2;
                add(new THREE.BoxGeometry(0.46, 0.46, 0.04), glow, Math.sin(a) * 0.37, 0, Math.cos(a) * 0.37, 0, a, 0);
            }
            const edge = metal(0x94a3b8, 0.35);
            for (const x of [-1, 1]) for (const z of [-1, 1]) add(new THREE.BoxGeometry(0.07, 0.76, 0.07), edge, x * 0.35, 0, z * 0.35);
            add(cyl(0.13, 0.08), edge, 0, 0.4, 0);
            add(new THREE.SphereGeometry(0.07, seg, 10), glow, 0, 0.46, 0);
            return true;
        }
        if (type === 'warp-drive') {
            const hull = metal(0xb8c2cf, 0.32), pod = metal(0x9aa6b4, 0.36), blue = lit(0x1fb6ff, 0.85), red = lit(0xff4a12, 0.8);
            const L = Math.PI / 2;
            add(cyl(0.2, 1.0), hull, 0, 0, 0, 0, 0, L);
            add(new THREE.ConeGeometry(0.2, 0.26, seg), hull, -0.63, 0, 0, 0, 0, L);
            add(new THREE.SphereGeometry(0.19, seg, 14), blue, 0.5, 0, 0);
            for (const s of [-1, 1]) {
                add(cyl(0.115, 0.92), pod, -0.05, 0.12, s * 0.44, 0, 0, L);
                add(new THREE.SphereGeometry(0.122, seg, 12), red, 0.41, 0.12, s * 0.44);
                add(new THREE.BoxGeometry(0.62, 0.09, 0.05), blue, -0.08, 0.12, s * 0.335);
                add(new THREE.BoxGeometry(0.24, 0.05, 0.34), hull, -0.12, 0.05, s * 0.24, s * -0.3, 0, 0);
            }
            return true;
        }
        if (type === 'dilithium-crystal') {
            const glass = new THREE.MeshStandardMaterial({
                color: 0xff9de0, emissive: 0xc2377f, emissiveIntensity: 0.55, metalness: 0.05, roughness: 0.08,
                transparent: true, opacity: 0.84, flatShading: true,
            });
            const collar = metal(0x94a3b8, 0.25), cap = metal(0x334155, 0.5);
            add(new THREE.ConeGeometry(0.3, 0.56, 6), glass, 0, 0.28, 0);
            add(new THREE.ConeGeometry(0.3, 0.56, 6), glass, 0, -0.28, 0, Math.PI, 0, 0);
            add(new THREE.TorusGeometry(0.31, 0.05, 10, seg), collar, 0, 0, 0, Math.PI / 2, 0, 0);
            add(cyl(0.16, 0.12), cap, 0, 0.52, 0);
            add(cyl(0.16, 0.12), cap, 0, -0.52, 0);
            return true;
        }
        if (type === 'nova-core') {
            // A pocket star, held off the walls by three gyroscope rings.
            const gold = metal(0xd9a441, 0.28), violet = metal(0x6a4fc9, 0.34);
            add(new THREE.IcosahedronGeometry(0.22, isMobile ? 1 : 2), lit(0xff9a2e, 0.95));
            add(new THREE.TorusGeometry(0.34, 0.028, 10, seg * 2), violet, 0, 0, 0, 1.15, 0.5, 0);
            add(new THREE.TorusGeometry(0.42, 0.03, 10, seg * 2), gold, 0, 0, 0, 0.35, -0.7, 0);
            add(new THREE.TorusGeometry(0.5, 0.036, 10, seg * 2), violet, 0, 0, 0);
            for (const s of [-1, 1]) add(cyl(0.07, 0.14), gold, s * 0.55, 0, 0, 0, 0, Math.PI / 2);
            add(cyl(0.2, 0.1, 0.13), gold, 0, -0.55, 0);
            return true;
        }
        return false;
    }

    // ── Effects ─────────────────────────────────────────────────────────────
    function glowTexture(THREE, stops) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        stops.forEach(([at, col]) => r.addColorStop(at, col));
        g.fillStyle = r;
        g.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
    }

    /**
     * One power, drawn into its own group. `update(p, t, size)` takes progress
     * 0..1, seconds, and the part's half height; it returns how the body itself
     * should be bent, for a caller that is allowed to move it.
     */
    function createPower(THREE, type) {
        const power = powerOf(type);
        if (!power) return null;
        const group = new THREE.Group();
        group.renderOrder = 5;
        const owned = [];
        const own = (o) => { owned.push(o); return o; };
        const additive = (color, map) => own(new THREE.MeshBasicMaterial({
            color, map: map || null, transparent: true, opacity: 0, depthWrite: false,
            blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        }));
        const soft = own(glowTexture(THREE, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]));
        const flash = new THREE.Sprite(own(new THREE.SpriteMaterial({
            map: soft, color: PARTS[type].color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
        })));
        group.add(flash);
        const bend = { stretch: 1, thin: 1, x: 0, hideBody: false, hideLegs: false, hatOff: 0 };
        let step = () => {};

        if (power === 'time') {
            // A clock face on the floor with its hands going the wrong way, and arcs
            // off the core.
            const dial = new THREE.Group();
            group.add(dial);
            const ink = additive(0x7df9ff);
            for (let i = 0; i < 60; i++) {
                const big = i % 5 === 0, a = i / 60 * TAU;
                const m = new THREE.Mesh(own(new THREE.PlaneGeometry(big ? 0.05 : 0.02, big ? 0.26 : 0.12).rotateX(-Math.PI / 2)), ink);
                m.position.set(Math.sin(a) * 1.6, 0, Math.cos(a) * 1.6);
                m.rotation.y = a;
                dial.add(m);
            }
            dial.add(new THREE.Mesh(own(new THREE.RingGeometry(1.78, 1.81, 72).rotateX(-Math.PI / 2)), ink));
            const hands = [[1.35, 0.05], [0.9, 0.08]].map(([len, w]) => {
                const m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2)), ink);
                dial.add(m);
                return m;
            });
            const N = 9;
            const arcs = [0, 1, 2, 3].map(() => {
                const geo = own(new THREE.BufferGeometry());
                geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
                const l = new THREE.Line(geo, own(new THREE.LineBasicMaterial({
                    color: 0xb9f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
                })));
                l.frustumCulled = false;
                group.add(l);
                return l;
            });
            let last = -1;
            step = (p, t, size) => {
                const floor = group.userData.floorY == null ? -size : group.userData.floorY;
                dial.position.y = floor + 0.02;
                dial.scale.setScalar(0.6 + 0.4 * smooth(0, 0.25, p));
                ink.opacity = smooth(0.02, 0.15, p) * (1 - smooth(0.75, 1, p)) * 0.8;
                hands[0].rotation.y = smooth(0.05, 0.95, p) * TAU * 6;
                hands[1].rotation.y = smooth(0.05, 0.95, p) * TAU * 0.5 + 0.8;
                const tick = Math.floor(t * 16);
                arcs.forEach((l, i) => {
                    l.material.opacity = (1 - smooth(0.7, 1, p)) * smooth(0, 0.06, p) * ((tick + i) % 3 ? 0.95 : 0.25);
                    if (tick === last) return;
                    const a = Math.random() * TAU, e = (Math.random() - 0.3) * 1.6, reach = size + 0.5 + Math.random() * 0.5;
                    const pos = l.geometry.attributes.position;
                    for (let k = 0; k < N; k++) {
                        const f = k / (N - 1), j = (k && k < N - 1) ? 0.16 : 0;
                        pos.setXYZ(k,
                            Math.cos(a) * Math.cos(e) * reach * f + (Math.random() - 0.5) * j,
                            Math.sin(e) * reach * f + (Math.random() - 0.5) * j,
                            Math.sin(a) * Math.cos(e) * reach * f + (Math.random() - 0.5) * j);
                    }
                    pos.needsUpdate = true;
                });
                last = tick;
                flash.material.opacity = Math.max(1 - smooth(0, 0.16, p), 0.35 * (1 - smooth(0.6, 1, p)));
                flash.scale.setScalar(2.2 + 3 * (1 - smooth(0, 0.2, p)));
            };
        } else if (power === 'warp') {
            const N = 46, dummy = new THREE.Object3D();
            const streaks = new THREE.InstancedMesh(own(new THREE.BoxGeometry(1, 0.014, 0.014)), additive(0xbfeaff), N);
            streaks.frustumCulled = false;
            const seeds = Array.from({ length: N }, (_, i) => ({ y: ((i * 0.618) % 1) * 3 - 1.1, z: ((i * 0.377) % 1) * 3 - 1.9, o: (i * 0.731) % 1, v: 0.7 + ((i * 0.29) % 1) }));
            group.add(streaks);
            const ring = new THREE.Mesh(own(new THREE.TorusGeometry(1, 0.025, 8, 48)), additive(0x8ff6ff));
            ring.rotation.y = Math.PI / 2;
            group.add(ring);
            step = (p, t, size) => {
                const on = smooth(0, 0.18, p) * (1 - smooth(0.8, 1, p));
                streaks.material.opacity = on * 0.75;
                seeds.forEach((s, i) => {
                    const f = (s.o + t * s.v * 1.5) % 1;
                    dummy.position.set(4 - f * 8, s.y, s.z);
                    dummy.scale.set(0.05 + on * 1.7, 1, 1);
                    dummy.updateMatrix();
                    streaks.setMatrixAt(i, dummy.matrix);
                });
                streaks.instanceMatrix.needsUpdate = true;
                // Wind up, gone, back in from the other side.
                const wind = smooth(0.05, 0.3, p), jump = smooth(0.3, 0.38, p), back = smooth(0.62, 0.74, p);
                bend.stretch = 1;
                bend.x = -0.35 * wind * (1 - jump) + 9 * jump * (1 - back) * (p < 0.5 ? 1 : -1);
                bend.thin = 1 - 0.25 * wind * (1 - back);
                bend.hideBody = bend.hideLegs = p > 0.375 && p < 0.625;
                const hit = Math.max(p > 0.3 ? 1 - smooth(0.3, 0.5, p) : 0, p > 0.68 ? 1 - smooth(0.7, 0.95, p) : 0);
                ring.material.opacity = hit;
                ring.scale.setScalar(size * (0.6 + 2.2 * (1 - hit)));
                flash.material.opacity = hit * 0.9;
                flash.scale.set(5, 1.2 + size, 1);
            };
        } else if (power === 'recrystallise') {
            const glass = own(new THREE.MeshStandardMaterial({
                color: 0xffb3e6, emissive: 0xd0408c, emissiveIntensity: 0.8, metalness: 0.05, roughness: 0.08, flatShading: true,
                transparent: true, opacity: 0.92,
            }));
            const geo = own(new THREE.OctahedronGeometry(0.13, 0).scale(0.6, 1.5, 0.6));
            const shards = Array.from({ length: 18 }, (_, i) => {
                const m = new THREE.Mesh(geo, glass);
                m.userData = { a: i * 2.399, y: (i / 17) * 2 - 1, r: 0.75 + ((i * 0.37) % 1) * 0.6, s: 0.7 + ((i * 0.53) % 1) * 0.9 };
                group.add(m);
                return m;
            });
            const beams = [0xff5a5a, 0xffb14a, 0xfff36b, 0x6dff8c, 0x5cc8ff, 0xb77bff].map((c, i) => {
                const m = new THREE.Mesh(own(new THREE.PlaneGeometry(2.6, 0.09).translate(1.3, 0, 0)), additive(c));
                m.rotation.z = -0.32 + i * 0.13;
                group.add(m);
                return m;
            });
            step = (p, t, size) => {
                const out = smooth(0.04, 0.22, p) * (1 - smooth(0.62, 0.84, p));
                shards.forEach((m) => {
                    const d = m.userData, a = d.a + t * 1.7, r = d.r * out * (size + 0.25);
                    m.position.set(Math.cos(a) * r, d.y * size * (0.75 + 0.35 * out), Math.sin(a) * r);
                    m.rotation.set(a * 1.3 * out, a * out, 0);
                    m.scale.setScalar(Math.max(0.001, d.s * smooth(0.01, 0.1, p) * (1 - smooth(0.78, 0.9, p))));
                });
                beams.forEach((m) => { m.material.opacity = smooth(0.74, 0.84, p) * (1 - smooth(0.9, 1, p)) * 0.75; });
                bend.hideBody = p > 0.06 && p < 0.8;      // the shoes dance on without it
                bend.hatOff = smooth(0.02, 0.18, p) * (1 - smooth(0.72, 0.86, p));
                const pop = Math.max(1 - smooth(0, 0.14, p), smooth(0.76, 0.82, p) * (1 - smooth(0.82, 0.98, p)));
                bend.stretch = 1 + 0.16 * smooth(0.78, 0.84, p) * (1 - smooth(0.84, 1, p));
                flash.material.opacity = pop;
                flash.scale.setScalar(1.5 + 2.4 * pop);
            };
        } else if (power === 'transfunction') {
            const rings = [0, 1, 2].map(() => {
                const m = new THREE.LineSegments(own(new THREE.EdgesGeometry(own(new THREE.BoxGeometry(1, 1, 1)))),
                    own(new THREE.LineBasicMaterial({ color: 0x7ef9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
                group.add(m);
                return m;
            });
            step = (p, t, size) => {
                rings.forEach((m, i) => {
                    const f = (p * 2.4 + i / 3) % 1;
                    m.scale.setScalar(size * (0.9 + f * 4.4));
                    m.rotation.set(t * 0.5 + i, t * 0.9, i * 0.6);
                    m.material.opacity = (1 - f) * (1 - smooth(0.82, 1, p)) * smooth(0, 0.08, p);
                });
                flash.material.opacity = 0.35 * (0.5 + 0.5 * Math.sin(t * 12)) * (1 - smooth(0.85, 1, p));
                flash.scale.setScalar(2.4);
            };
        } else if (power === 'gravity') {
            // Its own small solar system: planets on tilted orbits round the part.
            const worlds = [[0xff7a5c, 0.075, 1.0, 2.4], [0x5cc8ff, 0.11, 1.4, 1.6], [0xb77bff, 0.09, 1.8, 1.15], [0xffe08a, 0.055, 2.1, 0.9]].map(([c, r, orbit, speed], i) => {
                const tilt = new THREE.Group();
                tilt.rotation.set(0.3 + i * 0.12, 0, (i % 2 ? -1 : 1) * 0.22);
                const path = new THREE.Mesh(own(new THREE.TorusGeometry(orbit, 0.007, 6, 72).rotateX(Math.PI / 2)), additive(c));
                const ball = new THREE.Mesh(own(new THREE.SphereGeometry(r, 16, 12)),
                    own(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.6 })));
                tilt.add(path, ball);
                group.add(tilt);
                return { tilt, path, ball, orbit, speed, at: i * 1.9 };
            });
            step = (p, t, size) => {
                const on = smooth(0, 0.14, p) * (1 - smooth(0.88, 1, p));
                worlds.forEach((w) => {
                    const a = w.at + t * w.speed;
                    w.tilt.scale.setScalar(Math.max(0.001, on * (0.75 + size * 0.4)));
                    w.ball.position.set(Math.cos(a) * w.orbit, 0, Math.sin(a) * w.orbit);
                    w.path.material.opacity = 0.45 * on;
                });
                flash.material.opacity = 0.5 * on * (0.85 + 0.15 * Math.sin(t * 5));
                flash.scale.setScalar(1.5 + size * 1.4);
            };
        }

        return {
            group,
            power,
            update(p, t, size) { step(clamp01(p), t, size); return bend; },
            dispose() {
                if (group.parent) group.parent.remove(group);
                owned.forEach((o) => { if (o && o.dispose) o.dispose(); });
            },
        };
    }

    return { PARTS, isNovelty, powerOf, buildMesh, createPower };
});

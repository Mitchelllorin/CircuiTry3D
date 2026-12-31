/**
 * The idle show. Leave the board alone and the parts take turns: one stands up,
 * pulls on real shoes and a hat, hops out onto clear floor and does its own
 * dance, then the next one goes, round and round until somebody touches it.
 *
 * It is a lie told to the GPU. Only `mesh` transforms are written, never
 * `component.position`, which is what the solver, Arrange and every save read.
 * stop() puts every part, the lights and the camera back in one frame.
 *
 * Two ideas do most of the work:
 *   - Feet are placed on the floor in world space and the legs are solved to
 *     reach them. A planted foot stays planted while the body moves over it,
 *     which is the difference between dancing and being waved about.
 *   - A dance is a function of the beat, so it can be tested, and played
 *     backwards (the flux capacitor does).
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    (typeof window !== 'undefined' ? window : globalThis).IdleShow = api;
})(this, function () {
    'use strict';

    const PI = Math.PI, TAU = PI * 2;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const seg = (a, b, v) => ease((v - a) / (b - a));
    const sin = Math.sin, cos = Math.cos, abs = Math.abs;
    /** 1 on the beat, falling away before the next: the accent in every bounce. */
    const hit = (b) => Math.pow(1 - (b - Math.floor(b)), 2);
    /** An up-and-back between two beats. */
    const arc = (a, b, v) => (v <= a || v >= b ? 0 : sin(PI * (v - a) / (b - a)));

    // ── Choreography ────────────────────────────────────────────────────────
    // Lengths are in leg-lengths, so the same steps fit a resistor and a battery.
    //   x, z      where the body is over the floor (z towards the camera)
    //   y         body height against standing (negative = bent knees)
    //   yaw       which way it faces (0 = the camera)
    //   pitch     bow forward (+) or lean back
    //   roll      tip to its left or right
    //   sq        stretch (>1) or squash (<1)
    //   inv       0 standing, 1 upside down on its hat
    //   L, R      each foot: x, z on the floor, y off it, yaw, pitch (+ = heel up)
    //   hat       y lift, spin, tip, x
    const BEATS = 16;
    const BEAT_S = 0.52;
    const HIP = 0.24;

    function rest() {
        return {
            x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sq: 1, inv: 0,
            L: { x: -HIP, y: 0, z: 0.05, yaw: -0.22, pitch: 0 },
            R: { x: HIP, y: 0, z: 0.05, yaw: 0.22, pitch: 0 },
            hat: { y: 0, spin: 0, tip: 0, x: 0 },
        };
    }

    /**
     * A foot that steps. It stands still on path(n), then swings to path(n + 1)
     * during the first `swing` of each period. Never slides.
     */
    function step(foot, b, period, phase, swing, height, path) {
        const u = (b - phase) / period, n = Math.floor(u);
        const s = clamp((u - n) / swing, 0, 1), e = ease(s);
        const a = path(n), c = path(n + 1);
        foot.x = lerp(a.x, c.x, e);
        foot.z = lerp(a.z, c.z, e);
        foot.yaw = lerp(a.yaw || 0, c.yaw || 0, e);
        foot.y = height * sin(PI * s);
        foot.pitch = 0.5 * sin(PI * s) * (1 - s);
        return s < 1;
    }

    /** Puts a foot beside a body that is facing `yaw`. */
    function under(foot, p, side, fwd, out) {
        const c = cos(p.yaw), s = sin(p.yaw), o = side * (out == null ? HIP : out), f = fwd || 0;
        foot.x = p.x + c * o + s * f;
        foot.z = p.z - s * o + c * f;
        foot.yaw = p.yaw + side * 0.12;
    }

    const DANCES = {
        /** Glides backwards across the floor, spins, glides home, up on the toes. */
        moonwalk(b, p) {
            const V = 0.24;
            const out = b < 8;
            const k = out ? clamp(b, 0, 6) : clamp(b - 8, 0, 6);
            const dir = out ? -1 : 1;                       // travel, against its facing
            p.x = out ? -V * k : -V * 6 + V * k;
            const face = out ? PI / 2 : -PI / 2;
            const turn = seg(6, 7.8, b) * (PI + TAU) + seg(14, 15.2, b) * (PI / 2 + TAU);
            p.yaw = lerp(0, PI / 2, seg(0, 0.7, b)) + turn;
            const gliding = (b < 6) || (b >= 8 && b < 14);
            if (gliding) {
                // One foot flat and sliding back, the other up on its toe and still.
                const n = Math.floor(k), f = ease(k - n);
                const slide = (o) => {
                    const own = n % 2 === o;
                    const at = (m) => 2 * V * Math.ceil((m - o) / 2) - V * 0.5 + (o ? V : 0);
                    return { d: own ? lerp(at(n), at(n + 1), f) : at(n), own };
                };
                [['L', 0, -1], ['R', 1, 1]].forEach(([id, o, side]) => {
                    const s = slide(o);
                    const base = out ? 0 : -V * 6;
                    p[id].x = base + dir * (s.d - V * 0.5);
                    p[id].z = (out ? -side : side) * 0.13;
                    p[id].yaw = face;
                    p[id].pitch = s.own ? 0 : 0.75 * sin(PI * clamp((k - n) * 1.1, 0, 1)) ;
                });
                p.y = -0.07 - 0.03 * sin(k * PI) ** 2;
                p.pitch = 0.16;
                p.hat.tip = 0.2;
            } else {
                under(p.L, p, -1, 0, 0.12);
                under(p.R, p, 1, 0, 0.12);
                const toes = seg(14.8, 15.1, b) * (1 - seg(15.7, 16, b));
                p.L.pitch = p.R.pitch = toes * 0.95 + 0.25 * arc(6, 8, b);
                p.y = toes * 0.2;
                p.pitch = -0.1 * toes;
                p.hat.tip = 0.35 * toes;
            }
        },

        /** Shuffles, wings, and the hat goes up in the air and comes back. */
        tap(b, p) {
            const drift = 0.42 * sin(b * PI / 8);
            const side = (n, s) => ({ x: 0.42 * sin(n * PI / 8) + s * HIP * 0.8, z: 0.06, yaw: s * 0.4 });
            step(p.L, b, 1, 0, 0.42, 0.15, (n) => side(n, -1));
            step(p.R, b, 1, 0.5, 0.42, 0.15, (n) => side(n, 1));
            // The shuffle: a brush out and back on the off beats.
            const q = (b * 2) % 2;
            const brush = q < 1 ? sin(q * PI) : 0, other = q >= 1 ? sin((q - 1) * PI) : 0;
            p.L.z += 0.2 * brush; p.L.pitch -= 0.35 * brush;
            p.R.z += 0.2 * other; p.R.pitch -= 0.35 * other;
            p.x = drift;
            p.y = -0.05 - 0.045 * hit(b * 2);
            p.roll = 0.09 * sin(b * PI);
            p.yaw = 0.3 * sin(b * PI / 4);
            // Wings: both feet flick out and home while it hangs in the air.
            for (const at of [3.4, 7.4, 11.4]) {
                const w = arc(at, at + 0.7, b);
                p.y += 0.3 * w;
                p.L.y += 0.27 * w; p.R.y += 0.27 * w;
                p.L.x -= 0.36 * w; p.R.x += 0.36 * w;
                p.L.yaw -= 0.5 * w; p.R.yaw += 0.5 * w;
            }
            const toss = arc(12, 14, b);
            p.hat.y = 1.35 * toss;
            p.hat.spin = seg(12, 14, b) * TAU * 2;
            p.hat.tip = seg(12, 14, b) * TAU;
            const bow = arc(14.4, 16, b);
            p.pitch = 0.45 * bow;
        },

        /** Running man, a kick each way, then a full turn in the air. */
        hiphop(b, p) {
            const air = arc(12, 13.2, b);
            if (b < 8) {
                const run = (foot, side, phase) => {
                    const u = (((b + phase) % 2) + 2) % 2;
                    foot.x = side * HIP * 0.9;
                    if (u < 0.5) {                                 // knee comes up
                        foot.y = 0.5 * sin(PI * u);
                        foot.z = lerp(-0.4, 0.1, ease(u * 2));
                        foot.pitch = 0.7 * (1 - u * 2);
                    } else if (u < 1) {                            // stamps down in front
                        foot.y = 0.5 * cos(PI * (u - 0.5));
                        foot.z = lerp(0.1, 0.3, ease(u * 2 - 1));
                        foot.pitch = 0;
                    } else {                                       // drags back
                        foot.y = 0;
                        foot.z = lerp(0.3, -0.4, ease(u - 1));
                        foot.pitch = 0.55 * ease(u - 1);
                    }
                    foot.yaw = side * 0.15;
                };
                run(p.L, -1, 0);
                run(p.R, 1, 1);
                p.y = -0.13 + 0.12 * abs(sin(b * PI));
                p.pitch = 0.14 + 0.1 * hit(b);
                p.roll = 0.06 * sin(b * PI);
            } else {
                // Kick left, kick right, and set for the jump.
                const kl = arc(8, 9.4, b), kr = arc(10, 11.4, b);
                p.L.x = -0.34; p.R.x = 0.34;
                p.L.z = 0.75 * kl; p.L.y = 0.42 * kl; p.L.pitch = -0.7 * kl;
                p.R.z = 0.75 * kr; p.R.y = 0.42 * kr; p.R.pitch = -0.7 * kr;
                p.roll = 0.2 * kl - 0.2 * kr;
                p.x = 0.13 * kl - 0.13 * kr;
                p.y = -0.12 - 0.05 * hit(b) - 0.22 * arc(11.3, 12.4, b) - 0.28 * arc(12.9, 14, b);
                p.y += 0.75 * air;
                p.yaw = TAU * seg(12, 13.2, b);
                p.L.y += 0.72 * air; p.R.y += 0.72 * air;
                if (air > 0) { under(p.L, p, -1, 0, 0.34); under(p.R, p, 1, 0, 0.34); }
                const freeze = seg(13.6, 14.1, b);                 // and hold it
                p.roll += -0.28 * freeze; p.yaw += -0.45 * freeze;
                p.hat.tip = 0.25 * freeze;
            }
            p.sq = 1 + 0.05 * sin(b * TAU) + 0.12 * air;
        },

        /** Heel digs, a grapevine each way, a slap behind, the hat waved off. */
        cowboy(b, p) {
            const vine = (n) => {                                   // where the body has got to
                const m = ((n % 8) + 8) % 8;
                return m < 4 ? m * 0.26 - 0.39 : (8 - m) * 0.26 - 0.39 - 0.13;
            };
            const v = b < 8;
            if (v) {
                const at = (n, side) => ({ x: vine(n) + side * HIP * 0.8, z: side > 0 && n % 2 ? -0.2 : 0.06, yaw: side * 0.35 });
                step(p.L, b, 1, 0.5, 0.5, 0.14, (n) => at(n + 0.5, -1));
                step(p.R, b, 1, 0, 0.5, 0.14, (n) => at(n, 1));
                p.x = lerp(vine(Math.floor(b)), vine(Math.floor(b) + 1), ease(b % 1));
                p.roll = 0.1 * sin(b * PI);
                p.y = -0.08 - 0.05 * hit(b);
            } else {
                // Heel dig out front, toe tap behind, on each foot in turn.
                const dig = (foot, side, a) => {
                    const h = arc(a, a + 1, b), t = arc(a + 1, a + 2, b);
                    foot.x = side * HIP;
                    foot.z = 0.55 * h - 0.45 * t;
                    foot.y = 0.05 * (h + t);
                    foot.pitch = -0.75 * h + 0.9 * t;
                    foot.yaw = side * (0.2 + 0.35 * h);
                };
                dig(p.L, -1, 8); dig(p.R, 1, 10);
                const kick = arc(12, 13.5, b);
                if (b >= 12) { p.L.z = 0.85 * kick; p.L.y = 0.62 * kick; p.L.pitch = -0.55 * kick; }
                p.y = -0.07 - 0.05 * hit(b) + 0.08 * kick;
                p.pitch = -0.2 * kick + 0.06;
                p.roll = 0.14 * (arc(8, 10, b) - arc(10, 12, b));
                p.x = 0.08 * (arc(8, 10, b) - arc(10, 12, b));
                const wave = seg(13.4, 14, b) * (1 - seg(15.2, 15.8, b));
                p.hat.y = 0.75 * wave;
                p.hat.x = 0.42 * wave;
                p.hat.tip = wave * (0.7 + 0.35 * sin(b * TAU));
                p.pitch += 0.14 * wave;
            }
            p.hat.tip += v ? 0.12 * hit(b) : 0;
        },

        /** Step-touch with everything in the hips, and a spin to end each phrase. */
        disco(b, p) {
            const phrase = Math.floor(b / 4), f = b - phrase * 4;
            const spin = seg(2.6, 3.9, f);
            const way = phrase % 2 ? -1 : 1;
            const sway = sin(b * PI);
            p.yaw = way * TAU * spin;
            p.x = 0.26 * sway * (1 - arc(2.4, 4, f));
            p.y = -0.08 + 0.06 * abs(sway);
            p.roll = -0.24 * sway * (1 - arc(2.4, 4, f));
            p.pitch = -0.06;
            p.L.x = -0.38; p.R.x = 0.38;
            p.L.yaw = -0.35; p.R.yaw = 0.35;
            // The free foot points out to the side on the off beat.
            const l = Math.max(0, sway), r = Math.max(0, -sway);
            p.L.x -= 0.2 * l; p.L.pitch = 0.75 * l; p.L.z += 0.1 * l;
            p.R.x += 0.2 * r; p.R.pitch = 0.75 * r; p.R.z += 0.1 * r;
            if (f > 2.6 && f < 3.9) {
                const out = lerp(0.38, 0.13, arc(2.6, 3.9, f));
                under(p.L, p, -1, 0, out); under(p.R, p, 1, 0, out);
                p.L.pitch = p.R.pitch = 0.6 * arc(2.6, 3.9, f);
                p.y += 0.1 * arc(2.6, 3.9, f);
            }
            p.hat.tip = 0.14 * sway;
            p.hat.spin = b * 0.2;
        },

        /** Heels in, heels out, kick ahead, kick behind. */
        charleston(b, p) {
            const twist = sin(b * PI * 2);
            const u = b % 4;
            const fwd = arc(0, 1.2, u), back = arc(2, 3.2, u);
            const lead = Math.floor(b / 4) % 2 ? 'R' : 'L';
            const other = lead === 'L' ? 'R' : 'L';
            p.L.x = -0.2; p.R.x = 0.2;
            p.L.yaw = -0.1 + 0.65 * twist; p.R.yaw = 0.1 - 0.65 * twist;
            p.L.pitch = p.R.pitch = 0.22 * abs(twist);
            p[lead].z = 0.05 + 0.8 * fwd;
            p[lead].y = 0.45 * fwd;
            p[lead].pitch -= 0.6 * fwd;
            p[other].z = 0.05 - 0.7 * back;
            p[other].y = 0.4 * back;
            p[other].pitch += 1.1 * back;
            p.y = -0.12 + 0.09 * abs(sin(b * PI));
            p.pitch = -0.2 * fwd + 0.34 * back;
            p.roll = 0.07 * sin(b * PI);
            p.yaw = 0.45 * sin(b * PI / 4);
            p.hat.tip = 0.1 * twist;
            const jump = arc(14.4, 15.4, b);
            p.y += 0.45 * jump; p.L.y += 0.4 * jump; p.R.y += 0.4 * jump;
            p.L.x -= 0.4 * jump; p.R.x += 0.4 * jump;
        },

        /** Down in a squat throwing kicks, then up into a split jump. Twice. */
        cossack(b, p) {
            const half = b % 8;
            const down = seg(0.4, 1.2, half) * (1 - seg(5.6, 6.2, half));
            const k = half < 6 ? half : 0;
            const n = Math.floor(k), f = k - n;
            const kick = down * sin(PI * f);
            p.y = -0.52 * down + 0.13 * down * sin(PI * f);
            p.L.x = -0.26; p.R.x = 0.26;
            const id = n % 2 ? 'R' : 'L', side = n % 2 ? 1 : -1;
            p[id].z = 0.05 + 0.85 * kick;
            p[id].x += side * 0.12 * kick;
            p[id].y = 0.2 * kick;
            p[id].pitch = -0.75 * kick;
            p.pitch = -0.16 * down;
            p.roll = -side * 0.12 * kick;
            const leap = arc(6.1, 7.3, half);
            p.y += 0.95 * leap - 0.2 * arc(7.2, 8, half);
            p.L.y += 1.05 * leap; p.R.y += 1.05 * leap;
            p.L.x -= 0.62 * leap; p.R.x += 0.62 * leap;
            p.L.yaw -= 0.9 * leap; p.R.yaw += 0.9 * leap;
            p.sq = 1 + 0.12 * leap - 0.08 * arc(7.2, 8, half);
            p.yaw = b < 8 ? 0 : TAU * seg(14.1, 15.3, b);
        },

        /** Top rock, over onto the hat, a long head spin, and up into a freeze. */
        breakdance(b, p) {
            const over = seg(4, 5.4, b) * (1 - seg(11.6, 12.8, b));
            p.inv = over;
            if (b < 4.2) {
                const cross = sin(b * PI);
                const l = Math.max(0, cross), r = Math.max(0, -cross);
                p.L.x = -0.26 + 0.42 * l; p.L.z = 0.05 + 0.34 * l; p.L.y = 0.16 * sin(l * PI);
                p.R.x = 0.26 - 0.42 * r; p.R.z = 0.05 + 0.34 * r; p.R.y = 0.16 * sin(r * PI);
                p.yaw = 0.42 * cross; p.roll = 0.13 * cross;
                p.y = -0.1 + 0.07 * abs(cos(b * PI));
            }
            // Legs while it is upside down: wide, scissoring, tucked as it speeds up.
            const s = clamp(b - 5, 0, 7);
            p.yaw += TAU * (s < 5.5 ? s * s * 0.11 : 0.11 * 30.25 + (s - 5.5) * 1.1 * (1 - (s - 5.5) / 3)) * (b > 5 ? 1 : 0);
            const wide = 0.62 - 0.4 * arc(8, 11.2, b), sc = sin(b * PI);
            p.air = {
                L: { x: -wide, z: 0.35 * sc, y: 0.75 + 0.12 * sc, pitch: 0.9 },
                R: { x: wide, z: -0.35 * sc, y: 0.75 - 0.12 * sc, pitch: 0.9 },
            };
            if (b >= 12) {
                const pose = seg(12.8, 13.4, b);
                p.yaw = lerp(p.yaw, Math.round(p.yaw / TAU) * TAU, seg(11.6, 12.6, b));
                p.y = -0.22 * arc(12.4, 13.6, b);
                p.L.x = -0.26 - 0.22 * pose; p.R.x = 0.26 + 0.12 * pose;
                p.R.z = 0.05 + 0.2 * pose; p.R.pitch = -0.5 * pose;
                p.roll = 0.24 * pose; p.pitch = -0.12 * pose;
            }
        },

        /** Wide slow lunges, as if it weighed nothing, and a long turning leap. */
        starstep(b, p) {
            const lungeR = arc(3, 5, b), lungeL = arc(5, 7, b);
            const cut = arc(0.8, 2, b) - arc(2, 3.2, b);
            const guard = seg(0, 0.8, b) * (1 - seg(14.6, 15.6, b));
            p.L.x = lerp(-HIP, -0.48, guard) - 0.35 * lungeL;
            p.R.x = lerp(HIP, 0.48, guard) + 0.35 * lungeR;
            p.L.yaw = -0.6 * guard; p.R.yaw = 0.6 * guard;
            p.L.y = 0.1 * arc(5, 5.6, b); p.R.y = 0.1 * arc(3, 3.6, b);
            p.x = 0.34 * lungeR - 0.34 * lungeL;
            p.y = -0.2 * guard - 0.16 * (lungeR + lungeL);
            p.roll = -0.5 * lungeR + 0.5 * lungeL + 0.3 * cut;
            p.pitch = 0.5 * arc(1.4, 2.6, b);
            const jump = arc(8, 9.4, b), whirl = seg(8, 9.6, b), flourish = seg(11, 13, b);
            p.yaw = TAU * (whirl + flourish);
            p.y += 0.7 * jump;
            if (jump > 0 || (b > 11 && b < 13)) {
                under(p.L, p, -1, 0, 0.42); under(p.R, p, 1, 0, 0.42);
                p.L.y = p.R.y = 0.72 * jump;
                p.L.pitch = p.R.pitch = 0.3 * arc(11, 13, b);
            }
            p.roll += 0.35 * arc(8.4, 10.4, b) - 0.3 * arc(11, 13, b);
        },
    };

    /** The outfit goes with the dance: shoes, hat, and what the legs are wearing. */
    const OUTFITS = {
        moonwalk: { shoes: 'loafer', hat: 'fedora', leg: 0x15161b, cuff: 0.066 },
        tap: { shoes: 'spectator', hat: 'topper', leg: 0x1b1c22, cuff: 0.07 },
        hiphop: { shoes: 'hightop', hat: 'snapback', leg: 0x33405c, cuff: 0.085 },
        cowboy: { shoes: 'cowboy', hat: 'stetson', leg: 0x2c4a7c, cuff: 0.075 },
        disco: { shoes: 'platform', hat: 'pimp', leg: 0x6b2a8f, cuff: 0.15 },
        charleston: { shoes: 'oxford', hat: 'boater', leg: 0xb9a98a, cuff: 0.08 },
        cossack: { shoes: 'russian', hat: 'ushanka', leg: 0x26335e, cuff: 0.1 },
        breakdance: { shoes: 'trainer', hat: 'beanie', leg: 0x8c1f2a, cuff: 0.085 },
        starstep: { shoes: 'moonboot', hat: 'rocket', leg: 0xd8dce6, cuff: 0.1 },
    };
    // ── Arms ────────────────────────────────────────────────────────────────
    // Where each hand is, from its shoulder, in leg-lengths, in the body's own
    // frame: x out to that side, y up, z forward. `side` is -1 left, +1 right.
    // The elbow is solved, so only the hand is choreographed.
    const HANG = { x: 0.1, y: -0.52, z: 0.04 };
    const hand = (x, y, z) => ({ x, y, z });
    const mix = (a, b, k) => hand(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));
    /** Swings opposite the foot on the same side, the way anyone walks. */
    const swing = (p, side, amt, low) => hand(0.12, (low == null ? -0.48 : low) + 0.06 * abs(p[side < 0 ? 'R' : 'L'].z),
        0.04 + amt * clamp((p[side < 0 ? 'R' : 'L'].z - p[side < 0 ? 'L' : 'R'].z) * 1.4, -1, 1));
    const ARMS = {
        moonwalk(b, p, side) {
            // Low and loose through the glide, a finger to the brim on the toes.
            const toes = seg(14.8, 15.1, b) * (1 - seg(15.7, 16, b));
            const base = hand(0.16, -0.42 + 0.04 * hit(b), side * 0.1 - 0.08);
            if (side > 0) { const h = mix(base, hand(0.1, 0.5, 0.2), toes); h.toHat = toes * 0.9; return h; }
            return mix(base, hand(0.34, -0.2, 0.05), toes);
        },
        tap(b, p, side) {
            // Jazz hands out wide, and up to catch the hat.
            const toss = arc(12, 14, b);
            const out = hand(0.5, -0.06 + 0.06 * hit(b * 2), 0.12 + 0.05 * sin(b * TAU * 2 + side));
            return mix(out, hand(0.16, 0.85, 0.12), seg(12.2, 13, b) * (1 - seg(13.6, 14.2, b)) + 0 * toss);
        },
        hiphop(b, p, side) {
            const u = sin((b + (side > 0 ? 1 : 0)) * PI);
            const pump = hand(0.16, -0.3 + 0.08 * u, 0.3 * u);           // pumping, elbows bent
            if (b < 7.5) return pump;
            const air = arc(12, 13.2, b), freeze = seg(13.6, 14.1, b);
            const kick = side < 0 ? arc(10, 11.4, b) : arc(8, 9.4, b); // opposite arm to the kick
            let h = hand(0.36 + 0.1 * kick, -0.25 + 0.3 * kick, 0.1 + 0.25 * kick);
            h = mix(h, hand(0.12, 0.2, 0.18), air);
            // The freeze: one arm up, one folded.
            h = mix(h, side > 0 ? hand(0.3, 0.7, 0.05) : hand(-0.05, -0.05, 0.3), freeze);
            return mix(pump, h, seg(7.5, 8.5, b));
        },
        cowboy(b, p, side) {
            const wave = seg(13.4, 14, b) * (1 - seg(15.2, 15.8, b));
            if (side < 0) return hand(0.2, -0.26, -0.04);               // thumb in the belt
            const a = b * PI;                                            // a lasso, overhead
            const lasso = hand(0.08 + 0.16 * cos(a), 0.82 + 0.04 * sin(a * 2), 0.06 + 0.16 * sin(a));
            const low = hand(0.26, -0.22 + 0.1 * arc(8, 12, b), 0.12);   // the hat hand
            const h = mix(lasso, low, seg(7.2, 8.6, b));
            h.toHat = wave;
            return h;
        },
        disco(b, p, side) {
            // Point up and across, then down to the other hip, with the sway.
            const sway = sin(b * PI), f = b - Math.floor(b / 4) * 4, spin = arc(2.6, 3.9, f);
            if (side < 0) return mix(hand(0.2, -0.24, -0.02), hand(0.34, 0.1, 0.0), spin);
            const up = hand(0.42, 0.78, 0.16), down = hand(-0.22, -0.46, 0.22);
            return mix(mix(down, up, 0.5 + 0.5 * sway), hand(0.38, 0.2, 0.0), spin);
        },
        charleston(b, p, side) {
            const twist = sin(b * PI * 2);
            const s = swing(p, side, 0.4, -0.32);
            s.x = 0.2 + 0.1 * twist * side;                              // hands flapping out and in
            return s;
        },
        cossack(b, p, side) {
            const half = b % 8, leap = arc(6.1, 7.3, half);
            const folded = hand(-0.1, -0.05, 0.24 + (side > 0 ? 0.04 : 0));
            return mix(folded, hand(0.5, 0.42, 0.04), leap);
        },
        breakdance(b, p, side) {
            const over = p.inv, pose = b >= 12 ? seg(12.8, 13.4, b) : 0;
            const rock = hand(0.14, -0.12 + 0.06 * abs(sin(b * PI)), 0.26 + 0.08 * sin(b * PI + (side > 0 ? PI : 0)));
            // Upside down the hands go past the head to the floor.
            const floor = hand(0.22, 0.66, 0.12);
            const freeze = side > 0 ? hand(0.48, 0.32, 0.02) : hand(0.1, -0.2, 0.26);
            return mix(mix(rock, floor, over), freeze, pose);
        },
        starstep(b, p, side) {
            const drift = sin(b * PI / 4 + (side > 0 ? 0 : PI / 2));
            return hand(0.46, 0.06 + 0.24 * drift, 0.08 + 0.08 * drift);
        },
    };
    /** Where a hand is on a beat, eased in from hanging by `env`. */
    function handAt(name, beat, env, p, side) {
        const f = ARMS[name];
        const h = f ? f(clamp(beat, 0, BEATS), p, side) : HANG, k = env == null ? 1 : env;
        const out = mix(HANG, h, k);
        if (h.toHat) out.toHat = h.toHat * k;
        return out;
    }

/** What they all do together at the end of each round, in turn. */
    const FINALE = ['disco', 'hiphop', 'charleston'];
    // ── What they say ───────────────────────────────────────────────────────
    // One dry line per dance, shown at the top edge while the part dances. A part
    // with lines of its own uses them about half the time; the rest come from the
    // shared pool. Nothing comes round again until ten others have been said.
    const LINES = {
        any: [
            'Resistance is optional.',
            'All within spec.',
            'Grounded. Barely.',
            'Nobody signed off on this.',
            'This was not in the schematic.',
            'Tolerance: plus or minus a lot.',
            'Not rated for this.',
            'Load test in progress.',
            "The inspector's on break.",
            'Closed circuit. Open floor.',
            'Off the clock.',
            'Running on residual charge.',
            'You stopped. They didn\'t.',
            'Fully insulated. Emotionally.',
            'Somebody check the breaker.',
            'Code compliant. Mostly.',
            'Within the duty cycle.',
            'Back to work when you are.',
        ],
        battery: ['Nine volts and no supervision.', 'Fully charged. Unfortunately.', 'Positive attitude. Negative terminal.'],
        resistor: ['Four bands. One dancer.', 'Limiting current. Not moves.'],
        led: ['Forward biased.', 'Bright idea. Bad timing.'],
        lamp: ["Filament's holding.", 'Lights on. Nobody home.'],
        switch: ['Open to suggestions.', "Can't decide. On or off."],
        capacitor: ['Storing up for this.', 'Holding a charge. And a grudge.'],
        diode: ['Goes one way. Dances both.'],
        inductor: ['Resists change. Not this.'],
        motor: ['Spinning. Allegedly.'],
        speaker: ['Testing. One, two.'],
        everyone: ['Whole circuit\'s in.', 'Full load.', 'Everybody in series.', 'Parallel, technically.', 'Nobody leaves till the fuse does.'],
    };
    /** Next line for a part, never one of the last `recent` said. `rand` is 0..1. */
    function nextLine(type, said, rand, recent) {
        const ownAll = LINES[type] || [], anyAll = type === 'everyone' ? [] : LINES.any;
        const keep = Math.min(recent == null ? 10 : recent, ownAll.length + anyAll.length - 1);
        const fresh = (list) => list.filter((l) => said.slice(-keep).indexOf(l) < 0);
        const own = fresh(ownAll);
        const any = fresh(anyAll);
        const r = rand == null ? Math.random() : rand;
        let from = own.length && (r < 0.5 || !any.length) ? own : any;
        const k = ((r < 0.5 ? r * 2 : (r - 0.5) * 2) * from.length) | 0;
        return from[Math.min(k, from.length - 1)];
    }

    const ROSTER = ['moonwalk', 'cowboy', 'tap', 'breakdance', 'disco', 'cossack', 'charleston', 'hiphop'];
    const OWN_DANCE = {
        'flux-capacitor': 'hiphop', 'nova-core': 'starstep', 'warp-drive': 'moonwalk',
        'continuum-transfunctioner': 'disco', 'dilithium-crystal': 'charleston',
    };
    /** Which stretch of the dance the special parts spend on their power. */
    const POWER_BEATS = { time: [6, 12], transfunction: [2, 15], warp: [6.2, 12.2], recrystallise: [5, 12], gravity: [1.5, 15.4] };

    function danceFor(type, turn) { return OWN_DANCE[type] || ROSTER[((turn % ROSTER.length) + ROSTER.length) % ROSTER.length]; }

    /** The flux capacitor runs time backwards through the middle of its dance. */
    function warpBeat(power, b) {
        if (power !== 'time') return b;
        if (b < 7) return b;
        if (b < 10) return 7 - (b - 7) * 2;
        return lerp(1, BEATS, (b - 10) / (BEATS - 10));
    }

    // Where one figure ends and the next begins the raw numbers can disagree about
    // where a foot is. Those joins are found once per dance, and the difference is
    // worked off over the next half beat with the foot picked up, so it steps
    // across instead of jumping.
    const FIELDS = [['x'], ['y'], ['z'], ['yaw'], ['pitch'], ['roll'], ['sq'], ['inv']];
    for (const id of ['L', 'R']) for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) FIELDS.push([id, k]);
    for (const k of ['x', 'y', 'tip']) FIELDS.push(['hat', k]);
    const read = (p, f) => (f.length > 1 ? p[f[0]][f[1]] : p[f[0]]);
    const bump = (p, f, v) => { if (f.length > 1) p[f[0]][f[1]] += v; else p[f[0]] += v; };
    const isTurn = (f) => /yaw|tip|roll/.test(f[f.length - 1]);
    const wrap = (v) => v - Math.round(v / TAU) * TAU;
    const raw = (name, b) => { const p = rest(); DANCES[name](clamp(b, 0, BEATS), p); return p; };
    const JOIN = 0.55, joins = {};
    function joinsOf(name) {
        if (joins[name]) return joins[name];
        const found = [];
        let was = raw(name, 0);
        const H = 0.01;
        for (let i = 1; i <= BEATS / H; i++) {
            const b = i * H, now = raw(name, b);
            const gap = FIELDS.map((f) => { const d = read(was, f) - read(now, f); return isTurn(f) ? wrap(d) : d; });
            if (gap.some((d) => abs(d) > 0.05)) {
                let lo = b - H, hi = b;                        // close in on the exact beat
                for (let k = 0; k < 40; k++) {
                    const mid = (lo + hi) / 2, m = raw(name, mid);
                    const near = FIELDS.some((f) => { const d = read(was, f) - read(m, f); return abs(isTurn(f) ? wrap(d) : d) > 0.04; });
                    if (near) hi = mid; else lo = mid;
                }
                const a = raw(name, lo), c = raw(name, hi);
                found.push({ at: hi, gap: FIELDS.map((f) => { const d = read(a, f) - read(c, f); return isTurn(f) ? wrap(d) : d; }) });
            }
            was = now;
        }
        return (joins[name] = found);
    }
    function danced(name, beat) {
        const b = clamp(beat, 0, BEATS), p = raw(name, b);
        joinsOf(name).forEach((j) => {
            const u = (b - j.at) / JOIN;
            if (u < 0 || u >= 1) return;
            const left = 1 - ease(u);
            FIELDS.forEach((f, i) => { if (j.gap[i]) bump(p, f, j.gap[i] * left); });
            for (const id of ['L', 'R']) {
                const i = FIELDS.findIndex((f) => f[0] === id);
                p[id].y += 0.35 * Math.min(0.4, Math.hypot(j.gap[i], j.gap[i + 2])) * sin(PI * u);
            }
        });
        return p;
    }

    /** One finished pose: the dance, eased in from standing and back out. */
    function poseAt(name, beat, env) {
        const p = danced(name, beat), r = rest();
        const k = env == null ? 1 : env;
        if (k < 1) {
            // Whole turns unwind to nothing rather than spinning back.
            p.yaw -= Math.round(p.yaw / TAU) * TAU;
            for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'sq', 'inv']) p[key] = lerp(r[key], p[key], k);
            for (const id of ['L', 'R']) {
                p[id].yaw -= Math.round(p[id].yaw / TAU) * TAU;
                for (const key of ['x', 'y', 'z', 'yaw', 'pitch']) p[id][key] = lerp(r[id][key], p[id][key], k);
            }
            for (const key of ['y', 'x']) p.hat[key] *= k;
            p.hat.tip = (p.hat.tip - Math.round(p.hat.tip / TAU) * TAU) * k;
        }
        p.L.y = Math.max(0, p.L.y);
        p.R.y = Math.max(0, p.R.y);
        return p;
    }

    // ── Wardrobe ────────────────────────────────────────────────────────────
    function createWardrobe(THREE, isMobile) {
        const ROUND = isMobile ? 26 : 40;
        // The board is lit for small dark parts, so cloth and leather are mixed down
        // or a tan hat comes out white. Metals keep their colour.
        const std = (color, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign({
            color: new THREE.Color(color).multiplyScalar(metal > 0.5 ? 0.9 : 0.6), roughness: rough, metalness: metal || 0, side: THREE.DoubleSide,
        }, extra));
        const mesh = (geo, mat, parent, x, y, z) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x || 0, y || 0, z || 0);
            if (parent) parent.add(m);
            return m;
        };

        // A shoe is 1 long, heel at z = -0.48, toe at +0.5, sole on y = 0.
        function halfWidth(z, pointed) {
            if (z < -0.32) return 0.15 * Math.sqrt(Math.max(0, 1 - ((z + 0.32) / 0.16) ** 2));
            if (z < -0.04) return lerp(0.15, 0.128, ease((z + 0.32) / 0.28));
            if (z < 0.24) return lerp(0.128, 0.182, ease((z + 0.04) / 0.28));
            const t = clamp((z - 0.24) / 0.26, 0, 1);
            return pointed ? 0.182 * Math.pow(1 - Math.pow(t, 1.35), 0.95) : 0.182 * Math.sqrt(1 - t * t);
        }
        function table(points, z) {
            for (let i = 1; i < points.length; i++) {
                if (z <= points[i][0]) return lerp(points[i - 1][1], points[i][1], ease((z - points[i - 1][0]) / (points[i][0] - points[i - 1][0])));
            }
            return points[points.length - 1][1];
        }
        const LOW = [[-0.48, 0.25], [-0.36, 0.3], [-0.16, 0.29], [0.06, 0.22], [0.26, 0.15], [0.42, 0.125], [0.5, 0.09]];

        /** Skins the upper over the last, or any band of it: toe caps, counters. */
        function upper(opts) {
            const { z0 = -0.48, z1 = 0.5, grow = 1, pointed = false, height = LOW, y = 0 } = opts;
            const NZ = isMobile ? 26 : 38, NA = isMobile ? 14 : 20, v = [], idx = [];
            for (let i = 0; i <= NZ; i++) {
                // Bunched at the ends, where the outline turns fastest.
                const u = i / NZ, z = lerp(z0, z1, 0.5 - 0.5 * cos(PI * u));
                const w = halfWidth(clamp(z, -0.4799, 0.4995), pointed) * grow, h = table(height, z) * (1 + (grow - 1) * 0.7);
                for (let k = 0; k <= NA; k++) {
                    const a = PI * k / NA, c = cos(a), s = sin(a);
                    v.push(Math.sign(c) * Math.pow(abs(c), 0.62) * w, y + Math.pow(s, 0.72) * h, z);
                }
            }
            for (let i = 0; i < NZ; i++) for (let k = 0; k < NA; k++) {
                const a = i * (NA + 1) + k, b = a + NA + 1;
                idx.push(a, a + 1, b, b, a + 1, b + 1);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
            g.setIndex(idx);
            g.computeVertexNormals();
            return g;
        }

        /** A slab in the outline of the foot. */
        function sole(thick, opts) {
            const { grow = 1.08, pointed = false, z0 = -0.48, z1 = 0.5, y = 0 } = opts || {};
            const N = 30, right = [], left = [];
            for (let i = 0; i <= N; i++) {
                const z = lerp(z0, z1, 0.5 - 0.5 * cos(PI * i / N));
                const w = halfWidth(clamp(z, -0.4795, 0.499), pointed) * grow + 0.004;
                right.push(new THREE.Vector2(w, -z * (1 + (grow - 1) * 0.4)));
                left.push(new THREE.Vector2(-w, -z * (1 + (grow - 1) * 0.4)));
            }
            const g = new THREE.ExtrudeGeometry(new THREE.Shape(right.concat(left.reverse())), {
                depth: Math.max(0.004, thick - 0.016), bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, steps: 1,
            });
            g.rotateX(-PI / 2);
            g.translate(0, y + 0.008, 0);
            return g;
        }

        /** The part that goes round the ankle: a sock, a collar, a boot leg. */
        function shaft(rings, notch) {
            const N = isMobile ? 18 : 26, v = [], idx = [];
            rings.forEach(([y, rx, rz, cz], i) => {
                for (let k = 0; k <= N; k++) {
                    const a = TAU * k / N;
                    const dip = notch && i === rings.length - 1 ? notch * Math.pow(abs(sin(a)), 3) : 0;
                    v.push(cos(a) * rx, y - dip, cz + sin(a) * rz);
                }
            });
            for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) {
                const a = i * (N + 1) + k, b = a + N + 1;
                idx.push(a, b, a + 1, b, b + 1, a + 1);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
            g.setIndex(idx);
            g.computeVertexNormals();
            return g;
        }

        function laces(g, mat, n, heightTable, y, wide) {
            for (let i = 0; i < n; i++) {
                const z = lerp(-0.06, 0.2, i / (n - 1));
                const h = table(heightTable, z) + y;
                const bar = mesh(new THREE.CylinderGeometry(0.0125, 0.0125, wide, 8), mat, g, 0, h + 0.004, z);
                bar.rotation.set(0, (i % 2 ? 1 : -1) * 0.22, PI / 2);
            }
            for (const s of [-1, 1]) {
                const loop = mesh(new THREE.TorusGeometry(0.042, 0.0105, 7, 16), mat, g, s * 0.05, table(heightTable, -0.06) + y + 0.02, -0.055);
                loop.rotation.set(-1.0, s * 0.5, 0);
                loop.scale.set(1.25, 0.75, 1);
            }
        }

        const SHOES = {
            loafer() {
                const g = new THREE.Group();
                const patent = std(0x0c0d10, 0.16, 0.25), welt = std(0x17130f, 0.6);
                mesh(sole(0.035, { grow: 1.07, y: 0.045 }), welt, g);
                mesh(sole(0.05, { grow: 1.04, z1: -0.2 }), welt, g);
                mesh(upper({ y: 0.075 }), patent, g);
                mesh(upper({ y: 0.075, z0: 0.02, z1: 0.12, grow: 1.05 }), patent, g);
                const pin = mesh(new THREE.BoxGeometry(0.11, 0.012, 0.03), std(0xd9b45a, 0.25, 0.9), g, 0, 0.292, 0.07);
                pin.rotation.x = 0.35;
                mesh(shaft([[0.3, 0.1, 0.13, -0.22], [0.42, 0.095, 0.11, -0.23], [0.56, 0.1, 0.112, -0.23]]),
                    std(0xf6f7fb, 0.55, 0, { emissive: 0x8d93a6, emissiveIntensity: 0.25 }), g);
                return g;
            },
            spectator(two, one) {
                const g = new THREE.Group();
                const a = std(two || 0x111216, 0.2, 0.15), w = std(one || 0xf3f0e6, 0.34), edge = std(0x20170f, 0.55);
                mesh(sole(0.035, { grow: 1.09, y: 0.05 }), edge, g);
                mesh(sole(0.055, { grow: 1.05, z1: -0.17 }), edge, g);
                mesh(upper({ y: 0.08 }), w, g);
                mesh(upper({ y: 0.08, z0: 0.25, grow: 1.035 }), a, g);
                mesh(upper({ y: 0.08, z1: -0.25, grow: 1.035 }), a, g);
                mesh(upper({ y: 0.08, z0: -0.1, z1: 0.08, grow: 1.035 }), a, g);
                // Broguing: the ring of punched holes behind the toe cap.
                const dot = new THREE.SphereGeometry(0.0085, 6, 5), ink = std(0x050506, 0.9);
                for (let i = 1; i < 12; i++) {
                    const t = PI * i / 12, hw = halfWidth(0.235) * 1.03;
                    mesh(dot, ink, g, Math.sign(cos(t)) * Math.pow(abs(cos(t)), 0.62) * hw, 0.08 + Math.pow(sin(t), 0.72) * table(LOW, 0.235) * 1.03, 0.232);
                }
                laces(g, a, 4, LOW, 0.088, 0.12);
                mesh(new THREE.BoxGeometry(0.2, 0.006, 0.12), std(0xd6dbe2, 0.2, 0.95), g, 0, 0.004 + 0.044, 0.36);
                mesh(shaft([[0.3, 0.1, 0.13, -0.22], [0.44, 0.092, 0.105, -0.23], [0.55, 0.096, 0.108, -0.23]]), std(0x202127, 0.8), g);
                return g;
            },
            oxford() { return SHOES.spectator(0x7a4324, 0xefe4cc); },
            hightop(body) {
                const g = new THREE.Group();
                const canvas = std(body || 0xc92a2f, 0.82), rubber = std(0xf4f1e8, 0.55), white = std(0xffffff, 0.7), red = std(0x22283a, 0.6);
                mesh(sole(0.085, { grow: 1.1 }), rubber, g);
                mesh(sole(0.014, { grow: 1.125, y: 0.052 }), red, g);
                mesh(upper({ y: 0.075 }), canvas, g);
                mesh(upper({ y: 0.075, z0: 0.3, grow: 1.05 }), rubber, g);
                mesh(shaft([[0.29, 0.125, 0.17, -0.2], [0.4, 0.108, 0.13, -0.225], [0.54, 0.114, 0.128, -0.235], [0.6, 0.12, 0.132, -0.235]]), canvas, g);
                mesh(shaft([[0.585, 0.125, 0.138, -0.235], [0.615, 0.122, 0.134, -0.235]]), white, g);
                const tongue = mesh(new THREE.BoxGeometry(0.12, 0.34, 0.028), white, g, 0, 0.47, -0.095);
                tongue.rotation.x = 0.16;
                laces(g, white, 5, LOW, 0.085, 0.15);
                for (let i = 0; i < 3; i++) {
                    const bar = mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.15, 8), white, g, 0, 0.42 + i * 0.065, -0.078 - i * 0.008);
                    bar.rotation.set(0, (i % 2 ? 1 : -1) * 0.2, PI / 2);
                }
                for (const s of [-1, 1]) {
                    const badge = mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 20), white, g, s * 0.113, 0.46, -0.24);
                    badge.rotation.z = PI / 2;
                    const mark = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 5), red, g, s * 0.115, 0.46, -0.24);
                    mark.rotation.z = PI / 2;
                }
                return g;
            },
            trainer() {
                const g = new THREE.Group();
                const w = std(0xf2f4f7, 0.42), blue = std(0x1f6fe0, 0.4), foam = std(0xfafafa, 0.65), grip = std(0x1a1d24, 0.85), gum = std(0xe8452c, 0.45);
                mesh(sole(0.035, { grow: 1.08 }), grip, g);
                mesh(sole(0.075, { grow: 1.15, y: 0.03 }), foam, g);
                mesh(sole(0.05, { grow: 1.18, z1: -0.14, y: 0.05 }), gum, g);
                mesh(upper({ y: 0.095 }), w, g);
                mesh(upper({ y: 0.095, z0: 0.29, grow: 1.035 }), blue, g);
                mesh(upper({ y: 0.095, z1: -0.27, grow: 1.05 }), blue, g);
                for (const [a, b] of [[-0.14, -0.09], [-0.03, 0.02], [0.08, 0.13]]) mesh(upper({ y: 0.095, z0: a, z1: b, grow: 1.028 }), blue, g);
                mesh(shaft([[0.31, 0.125, 0.16, -0.21], [0.38, 0.118, 0.142, -0.22], [0.41, 0.112, 0.134, -0.22]]), blue, g);
                mesh(shaft([[0.36, 0.098, 0.115, -0.22], [0.56, 0.1, 0.112, -0.23]]), foam, g);
                laces(g, gum, 5, LOW, 0.105, 0.14);
                return g;
            },
            cowboy() {
                const g = new THREE.Group();
                const hide = std(0x8a4a22, 0.42), dark = std(0x4c2611, 0.45), thread = std(0xf0d9a0, 0.6), silver = std(0xd9dee6, 0.22, 0.95);
                mesh(sole(0.035, { grow: 1.07, pointed: true, y: 0.085 }), dark, g);
                const heel = mesh(new THREE.CylinderGeometry(0.128, 0.098, 0.1, 20), dark, g, 0, 0.05, -0.33);
                heel.scale.z = 1.12;
                mesh(upper({ y: 0.115, pointed: true }), hide, g);
                mesh(upper({ y: 0.115, z0: 0.31, pointed: true, grow: 1.05 }), dark, g);
                mesh(upper({ y: 0.115, z1: -0.33, pointed: true, grow: 1.05 }), dark, g);
                const LEG = [[0.32, 0.13, 0.18, -0.2], [0.44, 0.112, 0.138, -0.225], [0.62, 0.13, 0.15, -0.23], [0.84, 0.152, 0.168, -0.23], [0.92, 0.158, 0.174, -0.23]];
                mesh(shaft(LEG, 0.1), hide, g);
                // Stitched flames up each side of the leg, and the pull straps.
                for (const s of [-1, 1]) {
                    for (let i = 0; i < 3; i++) {
                        const pts = [];
                        for (let k = 0; k <= 14; k++) {
                            const t = k / 14, a = (t - 0.5) * 2 * (0.95 - i * 0.26);
                            const y = 0.5 + 0.05 * i + 0.3 * (1 - a * a) * (1 - i * 0.16);
                            const rx = table(LEG.map((r) => [r[0], r[1]]), y) + 0.007, rz = table(LEG.map((r) => [r[0], r[2]]), y) + 0.007;
                            pts.push(new THREE.Vector3(s * cos(a) * rx, y, -0.23 + sin(a) * rz));
                        }
                        mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0065, 5), thread, g);
                    }
                    mesh(new THREE.BoxGeometry(0.016, 0.11, 0.05), dark, g, s * 0.162, 0.85, -0.23);
                }
                const strap = mesh(new THREE.TorusGeometry(0.142, 0.012, 7, 24), dark, g, 0, 0.27, -0.27);
                strap.rotation.x = PI / 2 - 0.12;
                const star = new THREE.Shape();
                for (let i = 0; i < 16; i++) {
                    const a = i / 16 * TAU, r = i % 2 ? 0.03 : 0.07;
                    star[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r);
                }
                const spur = mesh(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: false }), silver, g, -0.006, 0.26, -0.53);
                spur.rotation.y = PI / 2;
                mesh(new THREE.BoxGeometry(0.025, 0.025, 0.1), silver, g, 0, 0.26, -0.47);
                return g;
            },
            platform() {
                const g = new THREE.Group();
                const glit = std(0xdfe6f2, 0.18, 0.95), pink = std(0xff4fb0, 0.3, 0.3), gold = std(0xf0bf4c, 0.24, 0.9);
                mesh(sole(0.15, { grow: 1.07 }), gold, g);
                mesh(sole(0.03, { grow: 1.1, y: 0.06 }), pink, g);
                mesh(sole(0.13, { grow: 1.04, z1: -0.16, y: 0.13 }), gold, g);
                const up = [[-0.48, 0.36], [-0.3, 0.38], [-0.12, 0.33], [0.08, 0.22], [0.26, 0.15], [0.42, 0.125], [0.5, 0.09]];
                mesh(upper({ y: 0.145, height: up }), glit, g);
                mesh(upper({ y: 0.145, height: up, z0: 0.27, grow: 1.045 }), pink, g);
                const star = new THREE.Shape();
                for (let i = 0; i < 10; i++) {
                    const a = i / 10 * TAU + PI / 2, r = i % 2 ? 0.032 : 0.075;
                    star[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r);
                }
                for (const s of [-1, 1]) {
                    const m = mesh(new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: false }), pink, g, s * 0.142, 0.3, -0.12);
                    m.rotation.y = s * PI / 2;
                }
                mesh(shaft([[0.46, 0.12, 0.155, -0.24], [0.62, 0.11, 0.128, -0.245]]), glit, g);
                return g;
            },
            russian(hide, trim) {
                const g = new THREE.Group();
                const red = std(hide || 0xb3202a, 0.3), gold = std(trim || 0xe2b34a, 0.3, 0.85), dark = std(0x1c1512, 0.6);
                mesh(sole(0.035, { grow: 1.06, y: 0.05 }), dark, g);
                mesh(sole(0.06, { grow: 1.03, z1: -0.2 }), dark, g);
                mesh(upper({ y: 0.08 }), red, g);
                const LEG = [[0.27, 0.13, 0.18, -0.2], [0.42, 0.115, 0.138, -0.225], [0.5, 0.124, 0.146, -0.23], [0.56, 0.118, 0.14, -0.23], [0.78, 0.15, 0.166, -0.23]];
                mesh(shaft(LEG), red, g);
                mesh(shaft([[0.73, 0.153, 0.169, -0.23], [0.81, 0.162, 0.178, -0.23]]), gold, g);
                mesh(upper({ y: 0.08, z0: 0.17, z1: 0.2, grow: 1.03 }), gold, g);
                return g;
            },
            moonboot() { return SHOES.russian(0xd3d8e4, 0x8a5cff); },
        };

        // Hats fit a head of radius 1 and sit with the brim at y = 0. +z is the front.
        function turned(profile, mat, parent, bend) {
            const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), ROUND);
            if (bend) {
                const p = g.attributes.position;
                for (let i = 0; i < p.count; i++) {
                    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), o = bend(x, y, z, r, Math.atan2(x, z));
                    p.setXYZ(i, o[0], o[1], o[2]);
                }
                g.computeVertexNormals();
            }
            return mesh(g, mat, parent);
        }
        /** A felt crown: dented along the top and pinched at the front. */
        const felt = (brimBend, crease, pinch, top) => (x, y, z, r, a) => {
            let nx = x, ny = y, nz = z * 1.12;
            if (r > 1.04) ny += brimBend(r, a);
            else if (y > 0.2) {
                const up = clamp(y / top, 0, 1);
                ny -= crease * up * up * Math.exp(-(x * x) / 0.05) * (0.7 + 0.3 * clamp(z + 0.5, 0, 1));
                const front = Math.exp(-((z - 0.62) ** 2) / 0.16) * up;
                nx *= 1 - pinch * front;
            }
            return [nx, ny, nz];
        };
        const band = (h, y, mat, parent, grow) => {
            const m = mesh(new THREE.CylinderGeometry(1.0 * grow, 1.03 * grow, h, ROUND, 1, true), mat, parent, 0, y, 0);
            m.scale.z = 1.12;
            return m;
        };

        const HATS = {
            fedora(color, ribbon) {
                const g = new THREE.Group(), m = std(color || 0x16171c, 0.88);
                turned([[1.72, 0.03], [1.74, 0.0], [1.4, -0.03], [1.04, 0.02], [1.03, 0.3], [0.96, 0.8], [0.86, 1.08], [0.6, 1.2], [0.25, 1.2], [0.0, 1.18]], m, g,
                    felt((r, a) => (r - 1.04) * (-0.42 * Math.max(0, cos(a)) + 0.5 * Math.max(0, -cos(a)) + 0.18 * abs(sin(a))), 0.36, 0.3, 1.2));
                band(0.26, 0.17, std(ribbon || 0xf3f4f7, 0.4), g, 1.025);
                return g;
            },
            topper() {
                const g = new THREE.Group(), silk = std(0x0e0f14, 0.24, 0.2);
                turned([[1.5, 0.06], [1.52, 0.02], [1.25, -0.02], [1.02, 0.02], [0.97, 0.5], [0.97, 1.0], [1.04, 1.62], [1.05, 1.68], [1.0, 1.71], [0.0, 1.71]], silk, g,
                    (x, y, z, r, a) => [x, y + (r > 1.1 ? (r - 1.02) * 0.62 * sin(a) ** 2 : 0), z * 1.1]);
                band(0.34, 0.2, std(0xb3202a, 0.4), g, 1.0);
                return g;
            },
            stetson() {
                const g = new THREE.Group(), m = std(0xc9a06a, 0.86);
                turned([[2.05, 0.03], [2.07, 0.0], [1.6, -0.03], [1.04, 0.02], [1.02, 0.35], [0.95, 0.95], [0.85, 1.24], [0.55, 1.34], [0.2, 1.32], [0, 1.3]], m, g,
                    felt((r, a) => Math.pow(r - 1.04, 1.35) * (0.95 * Math.pow(abs(sin(a)), 2.2) - 0.24 * abs(cos(a))), 0.44, 0.34, 1.34));
                band(0.2, 0.15, std(0x3d2413, 0.5), g, 1.03);
                const b = mesh(new THREE.BoxGeometry(0.3, 0.2, 0.05), std(0xdfe4ea, 0.22, 0.95), g, 0, 0.15, 1.2);
                b.rotation.x = -0.05;
                return g;
            },
            pimp() {
                const g = HATS.fedora(0x7a2fb0, 0xffd257);
                const plume = new THREE.Shape();
                plume.moveTo(0, 0);
                plume.quadraticCurveTo(0.36, 0.7, 0.1, 1.75);
                plume.quadraticCurveTo(-0.26, 0.9, 0, 0);
                const f = mesh(new THREE.ShapeGeometry(plume, 14), std(0xff5ab8, 0.6, 0, { emissive: 0x7a1050, emissiveIntensity: 0.4 }), g, 1.02, 0.12, -0.1);
                f.rotation.set(-0.55, 0.9, -0.25);
                const q = mesh(new THREE.CylinderGeometry(0.012, 0.02, 1.6, 6), std(0xfff2d0, 0.5), f, 0.05, 0.8, 0);
                q.rotation.z = -0.06;
                return g;
            },
            snapback() {
                const g = new THREE.Group(), m = std(0xd8432c, 0.78), bill = std(0x1d2a4d, 0.65), w = std(0xf7f7f7, 0.6);
                const dome = [];
                for (let i = 0; i <= 14; i++) { const t = i / 14 * PI / 2; dome.push([1.04 * cos(t * 0.999), 0.95 * sin(t) + 0.02]); }
                turned([[1.05, -0.08]].concat(dome), m, g, (x, y, z, r, a) => {
                    const seam = 1 - 0.028 * Math.pow(abs(cos(a * 3)), 26);
                    return [x * seam, y, z * 1.1 * seam];
                });
                for (let i = 0; i < 6; i++) {
                    const pts = [], a = i * PI / 3 + PI / 6;
                    for (let k = 0; k <= 10; k++) { const t = k / 10 * PI / 2; pts.push(new THREE.Vector3(sin(a) * 1.045 * cos(t), 0.955 * sin(t) + 0.02, cos(a) * 1.15 * cos(t))); }
                    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 5), bill, g);
                }
                mesh(new THREE.SphereGeometry(0.075, 12, 8), bill, g, 0, 0.98, 0);
                // The bill, curved, and worn off to one side.
                const NX = 16, NZ = 6, v = [], idx = [];
                for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
                    const a = lerp(-0.98, 0.98, i / NX), t = j / NZ, r = 1.03 + t * 0.86 * Math.pow(cos(a * 0.92), 0.7);
                    const x = sin(a) * r * 1.0;
                    v.push(x, -0.05 - 0.2 * x * x * 0.7 - 0.07 * t, cos(a) * r * 1.1);
                }
                for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
                const bg = new THREE.BufferGeometry();
                bg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
                bg.setIndex(idx);
                bg.computeVertexNormals();
                mesh(bg, bill, g);
                const bolt = new THREE.Shape([[0.05, 0.3], [-0.16, -0.04], [-0.01, -0.04], [-0.07, -0.32], [0.17, 0.05], [0.02, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
                const patch = mesh(new THREE.ExtrudeGeometry(bolt, { depth: 0.03, bevelEnabled: false }), w, g, 0, 0.46, 0.99);
                patch.rotation.x = -0.36;
                g.rotation.y = 0.5;
                return g;
            },
            boater() {
                const g = new THREE.Group(), straw = std(0xe9cf8d, 0.8);
                const ridges = [];
                for (let i = 0; i <= 10; i++) ridges.push([1.66 - i * 0.062, 0.02 + (i % 2) * 0.018]);
                turned([[1.68, -0.03]].concat(ridges, [[1.02, 0.03], [1.0, 0.6], [0.97, 0.66], [0.75, 0.64], [0.5, 0.665], [0.25, 0.64], [0, 0.66]]), straw, g, (x, y, z) => [x, y, z * 1.1]);
                band(0.36, 0.25, std(0x1f3f8f, 0.45), g, 1.01);
                band(0.12, 0.25, std(0xe03a3a, 0.45), g, 1.018);
                return g;
            },
            ushanka() {
                const g = new THREE.Group(), cloth = std(0x3a2a20, 0.7), fur = std(0x8d7763, 1.0, 0, { flatShading: true });
                turned([[1.0, 0.0], [1.02, 0.7], [0.94, 0.96], [0.6, 1.08], [0, 1.1]], cloth, g, (x, y, z) => [x, y, z * 1.08]);
                const fluffy = (geo, amp) => {
                    const p = geo.attributes.position;
                    for (let i = 0; i < p.count; i++) {
                        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
                        const n = 1 + amp * (sin(x * 23 + y * 31) * cos(z * 27 - y * 17) + 0.6 * sin(z * 41 + x * 37));
                        p.setXYZ(i, x * n, y * (1 + amp * 0.4 * sin(x * 29)), z * n);
                    }
                    geo.computeVertexNormals();
                    return geo;
                };
                const roll = mesh(fluffy(new THREE.TorusGeometry(1.06, 0.27, 12, 44), 0.035), fur, g, 0, 0.26, 0);
                roll.rotation.x = PI / 2; roll.scale.set(1, 1.08, 1.25);
                const peak = mesh(fluffy(new THREE.BoxGeometry(1.35, 0.66, 0.26, 12, 7, 3), 0.04), fur, g, 0, 0.5, 1.1);
                peak.rotation.x = -0.14;
                for (const s of [-1, 1]) {
                    const flap = mesh(fluffy(new THREE.SphereGeometry(0.4, 16, 12), 0.05), fur, g, s * 1.12, 0.02, -0.05);
                    flap.scale.set(0.5, 1.15, 1.05);
                    flap.rotation.z = s * 0.35;
                }
                const star = new THREE.Shape();
                for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + PI / 2, r = i % 2 ? 0.08 : 0.19; star[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); }
                const s = mesh(new THREE.ExtrudeGeometry(star, { depth: 0.04, bevelEnabled: false }), std(0xe2b34a, 0.25, 0.9), g, 0, 0.52, 1.24);
                s.rotation.x = -0.14;
                return g;
            },
            beanie() {
                const g = new THREE.Group(), knit = std(0x2b7a5a, 0.95), cuff = std(0xf0a22e, 0.95);
                const dome = [];
                for (let i = 0; i <= 12; i++) { const t = i / 12 * PI / 2; dome.push([1.06 * cos(t * 0.999), 0.82 * sin(t)]); }
                const rib = (x, y, z, r, a) => { const k = 1 + 0.022 * cos(a * 26); return [x * k, y, z * k * 1.08]; };
                turned(dome, knit, g, rib);
                turned([[1.09, -0.14], [1.15, -0.05], [1.15, 0.2], [1.08, 0.26]], cuff, g, rib);
                return g;
            },
            rocket() {
                // A tin space helmet off a cereal box: dome, visor, fin and a bobble.
                const g = new THREE.Group(), tin = std(0xcfd6e2, 0.26, 0.85), trim = std(0x8a5cff, 0.35, 0.3), glow = std(0xffb347, 0.4, 0, { emissive: 0xff8a1f, emissiveIntensity: 0.7 });
                const dome = [];
                for (let i = 0; i <= 14; i++) { const t = i / 14 * PI / 2; dome.push([1.08 * cos(t * 0.999), 1.05 * sin(t)]); }
                turned([[1.2, -0.12], [1.2, -0.02]].concat(dome), tin, g);
                band(0.16, -0.04, trim, g, 1.14).scale.z = 1;
                const fin = new THREE.Shape();
                fin.moveTo(-1.0, 0.1); fin.quadraticCurveTo(-1.15, 1.3, -0.5, 1.75); fin.quadraticCurveTo(-0.3, 1.15, 0.55, 0.9); fin.lineTo(-1.0, 0.1);
                const f = mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), trim, g, 0.04, 0, 0);
                f.rotation.y = -PI / 2;
                for (const s of [-1, 1]) {
                    mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 20), trim, g, s * 1.1, 0.22, 0).rotation.z = PI / 2;
                    mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.7, 8), tin, g, s * 1.2, 0.62, 0);
                    mesh(new THREE.SphereGeometry(0.09, 12, 10), glow, g, s * 1.2, 1.0, 0);
                }
                return g;
            },
        };

        /**
         * A white cartoon glove: rolled cuff, puffy palm, three fingers and a thumb,
         * three stitches down the back. Wrist at the origin, fingers up +y, back of
         * the hand to +z. About 1 long.
         */
        function glove() {
            const g = new THREE.Group();
            const cloth = std(0xffffff, 0.62, 0, { emissive: 0x2a2a30, emissiveIntensity: 1 }), seam = std(0x2a2d36, 0.8);
            turned([[0.15, 0.0], [0.17, 0.08], [0.215, 0.17], [0.23, 0.2], [0.19, 0.22], [0.15, 0.24]], cloth, g);
            const lip = mesh(new THREE.TorusGeometry(0.205, 0.035, 8, 26), cloth, g, 0, 0.2, 0);
            lip.rotation.x = PI / 2;
            const palm = mesh(new THREE.SphereGeometry(0.25, 22, 16), cloth, g, 0, 0.44, 0);
            palm.scale.set(1.0, 1.08, 0.64);
            const fingerGeo = new THREE.CylinderGeometry(0.072, 0.078, 0.3, 14), tipGeo = new THREE.SphereGeometry(0.072, 14, 10);
            [-0.125, 0, 0.125].forEach((x, i) => {
                const f = new THREE.Group();
                f.position.set(x, 0.6, 0.01);
                f.rotation.set(-0.22, 0, -x * 1.1);
                mesh(fingerGeo, cloth, f, 0, 0.13, 0);
                mesh(tipGeo, cloth, f, 0, 0.28, 0);
                f.scale.setScalar(i === 1 ? 1.06 : 1);
                g.add(f);
            });
            const thumb = new THREE.Group();
            thumb.position.set(0.21, 0.42, 0.02);
            thumb.rotation.set(-0.1, 0, -0.95);
            mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.22, 14), cloth, thumb, 0, 0.1, 0);
            mesh(new THREE.SphereGeometry(0.075, 14, 10), cloth, thumb, 0, 0.21, 0);
            g.add(thumb);
            [-0.08, 0, 0.08].forEach((x) => {
                const st = mesh(new THREE.BoxGeometry(0.018, 0.16, 0.01), seam, g, x, 0.47, 0.158);
                st.rotation.x = -0.05;
            });
            return g;
        }

        const cache = new Map();
        const get = (kind, name) => {
            const key = kind + ':' + name;
            if (!cache.has(key)) cache.set(key, (kind === 'shoe' ? SHOES : HATS)[name]());
            return cache.get(key);
        };
        let gloveKit = null;
        return { shoe: (n) => get('shoe', n), hat: (n) => get('hat', n), glove: () => (gloveKit = gloveKit || glove()), SHOES, HATS };
    }

    // ── The show ────────────────────────────────────────────────────────────
    const T_WAKE = 0.9, T_HOP = 0.75, T_HAT = 0.7;
    const T_IN = T_WAKE + T_HOP + T_HAT, T_DANCE = BEATS * BEAT_S, T_BOW = 0.9;
    // A turn lasts exactly 24 beats (six bars), so the music (js/show-beat.js)
    // keeps one steady beat from dancer to dancer and every dance starts on the
    // first beat of a bar. That leaves the walk home 0.91 s, against 1.0 before.
    const TURN_BEATS = 24;
    const T_HOME = TURN_BEATS * BEAT_S - (T_IN + T_DANCE + T_BOW);
    const T_TURN = TURN_BEATS * BEAT_S;
    const SHOE = 0.56;                      // world length of a shoe at scale 1

    function create(opts) {
        const { THREE, scene, camera, isMobile } = opts;
        const V3 = () => new THREE.Vector3();
        const wardrobe = createWardrobe(THREE, isMobile);
        const stage = new THREE.Group();
        stage.visible = false;
        const UP = new THREE.Vector3(0, 1, 0);
        let cast = [], turn = 0, t = 0, prev = 0, running = false, act = null, curAct = null, power = null, saved = null;
        const cam = { at: V3(), dist: 10, az: 0, el: 0.3, fov: 40 };

        // Legs and arms are the part's own leads: thin tinned wire that bends in one
        // smooth curve through the knee or elbow (a rubber hose, not a stick with a
        // ball in it). One tube each, bent in place every frame, so nothing is
        // allocated while it dances.
        const wireMat = new THREE.MeshStandardMaterial({ color: 0xc3c8d0, roughness: 0.3, metalness: 0.78 });
        const RAD = isMobile ? 10 : 14, RINGS = isMobile ? 18 : 26;
        function makeHose() {
            const pos = new Float32Array((RINGS + 1) * (RAD + 1) * 3), nor = new Float32Array(pos.length), idx = [];
            for (let i = 0; i < RINGS; i++) for (let k = 0; k < RAD; k++) {
                const a = i * (RAD + 1) + k, b = a + RAD + 1;
                idx.push(a, b, a + 1, b, b + 1, a + 1);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
            g.setIndex(idx);
            const m = new THREE.Mesh(g, wireMat);
            m.frustumCulled = false;
            const P = V3(), T = V3(), N = V3(), B = V3(), C = V3(), Q = V3(), tmp = V3();
            /** Bends the hose from `a` through `k` to `b`, radius r0 at `a` to r1 at `b`. */
            m.userData.bend = (a, k, b, r0, r1) => {
                // A quadratic Bezier that passes through the knee at its middle.
                C.copy(k).multiplyScalar(2).sub(tmp.copy(a).add(b).multiplyScalar(0.5));
                for (let i = 0; i <= RINGS; i++) {
                    const t = i / RINGS, u = 1 - t;
                    P.copy(a).multiplyScalar(u * u).addScaledVector(C, 2 * u * t).addScaledVector(b, t * t);
                    T.copy(C).sub(a).multiplyScalar(2 * u).addScaledVector(tmp.copy(b).sub(C), 2 * t).normalize();
                    if (i === 0) {
                        N.set(0, 0, 1);
                        if (Math.abs(T.z) > 0.9) N.set(1, 0, 0);
                    }
                    // Parallel transport, so the tube never twists or pinches.
                    N.addScaledVector(T, -N.dot(T)).normalize();
                    B.crossVectors(T, N);
                    // A touch thicker through the knee, the way a hose bunches.
                    const r = lerp(r0, r1, t) * (1 + 0.12 * Math.sin(PI * t));
                    for (let j = 0; j <= RAD; j++) {
                        const ang = TAU * j / RAD, c = Math.cos(ang), s = Math.sin(ang);
                        Q.copy(N).multiplyScalar(c).addScaledVector(B, s);
                        const o = (i * (RAD + 1) + j) * 3;
                        pos[o] = P.x + Q.x * r; pos[o + 1] = P.y + Q.y * r; pos[o + 2] = P.z + Q.z * r;
                        nor[o] = Q.x; nor[o + 1] = Q.y; nor[o + 2] = Q.z;
                    }
                }
                g.attributes.position.needsUpdate = true;
                g.attributes.normal.needsUpdate = true;
            };
            return m;
        }
        // Arms: a hose and a white cartoon glove each.
        const gloveKit = wardrobe.glove();
        /**
         * One dancer's kit: legs, arms, shoes, hat and the shadows under it. The solo
         * uses the one on the stage; the number at the end of each round gives
         * everybody their own.
         */
        function makeRig(group) {
            const leg = () => {
                const hose = makeHose(), shoe = new THREE.Group();
                group.add(hose, shoe);
                return { hose, shoe, kit: null, cuff: 0 };
            };
            const arm = (side) => {
                const hose = makeHose(), hand = gloveKit.clone();
                hand.scale.x = side;
                group.add(hose, hand);
                return { hose, hand };
            };
            const hat = new THREE.Group();
            group.add(hat);
            return { group, legs: { L: leg(), R: leg() }, arms: { L: arm(-1), R: arm(1) }, hatHolder: hat,
                hatSpring: { p: V3(), v: V3(), on: false }, shadows: null };
        }
        const soloRig = makeRig(stage);
        let rig = soloRig, legs = rig.legs, arms = rig.arms, hatHolder = rig.hatHolder, hatSpring = rig.hatSpring, shadows = null;

        // The pool of light it dances in, the beam, and a shadow under each foot.
        const radial = (stops) => {
            const c = document.createElement('canvas');
            c.width = c.height = 256;
            const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
            stops.forEach(([a, col]) => r.addColorStop(a, col));
            g.fillStyle = r;
            g.fillRect(0, 0, 256, 256);
            return new THREE.CanvasTexture(c);
        };
        const flat = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
        const pool = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({
            map: radial([[0, 'rgba(255,238,205,.62)'], [0.55, 'rgba(255,226,180,.36)'], [0.8, 'rgba(255,214,160,.12)'], [1, 'rgba(255,200,140,0)']]),
            transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        const shade = radial([[0, 'rgba(0,0,0,.85)'], [0.45, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]);
        const shadow = () => new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: shade, transparent: true, opacity: 0, depthWrite: false }));
        soloRig.shadows = { body: shadow(), L: shadow(), R: shadow() };
        shadows = soloRig.shadows;
        const beamTex = (() => {
            const c = document.createElement('canvas');
            c.width = 8; c.height = 128;
            const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 128);
            l.addColorStop(0, 'rgba(255,240,215,0)'); l.addColorStop(0.35, 'rgba(255,240,215,.5)'); l.addColorStop(1, 'rgba(255,240,215,0)');
            g.fillStyle = l;
            g.fillRect(0, 0, 8, 128);
            return new THREE.CanvasTexture(c);
        })();
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.75, 7, 32, 1, true).translate(0, 3.5, 0), new THREE.MeshBasicMaterial({
            map: beamTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        }));
        pool.renderOrder = 1;
        Object.values(shadows).forEach((m) => { m.renderOrder = 2; });
        stage.add(pool, beam, shadows.body, shadows.L, shadows.R);
        /** Points the drawing at one dancer's kit. */
        function use(r) {
            rig = r; legs = r.legs; arms = r.arms; hatHolder = r.hatHolder; hatSpring = r.hatSpring; shadows = r.shadows;
        }
        // The rest of the cast's kits, made the first time there is a number to do.
        const troupe = [];
        function troupeRig(i) {
            if (!troupe[i]) {
                const g = new THREE.Group(), r = makeRig(g);
                r.shadows = { body: shadow(), L: shadow(), R: shadow() };
                Object.values(r.shadows).forEach((m) => { m.renderOrder = 2; g.add(m); });
                troupe[i] = r;
            }
            return troupe[i];
        }

        const veil = document.createElement('div');
        veil.className = 'idle-show-veil';
        veil.style.opacity = '0';
        const line = document.createElement('div');
        line.className = 'idle-show-line';
        line.style.opacity = '0';
        const said = [];

        const v0 = V3();
        /** What a part measures standing up: long parts stand on end. */
        function measure(c) {
            const m = c.mesh, q = m.quaternion.clone(), s = m.scale.clone();
            const uprightBox = (fit) => {
                const box = new THREE.Box3();
                fit.forEach((o) => {
                    const b = new THREE.Box3().setFromObject(o);
                    box.union(b);
                });
                return box;
            };
            m.quaternion.identity();
            m.updateMatrixWorld(true);
            const solid = [];
            m.traverse((o) => {
                if (!o.isMesh || !o.visible || o.userData.isSelectionBox || o.userData.isConnectionPoint) return;
                const size = new THREE.Box3().setFromObject(o).getSize(V3());
                solid.push({ o, v: Math.max(size.x, 0.001) * Math.max(size.y, 0.001) * Math.max(size.z, 0.001) });
            });
            const most = Math.max(...solid.map((e) => e.v), 1e-6);
            const body = solid.filter((e) => e.v > most * 0.02).map((e) => e.o);
            const lying = uprightBox(body).getSize(V3());
            const tall = lying.x > lying.y * 1.45;
            const stand = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tall ? PI / 2 : 0);
            m.quaternion.copy(stand);
            m.updateMatrixWorld(true);
            const box = uprightBox(body);
            // The hat goes on the head, not on a terminal or a lead sticking out of it.
            const head = uprightBox(solid.filter((e) => e.v > most * 0.06).map((e) => e.o));
            const centre = box.getCenter(V3()).sub(m.position), size = box.getSize(V3());
            const out = {
                stand, tall, centre, h: size.y / 2, w: size.x / 2, d: size.z / 2,
                top: head.max.y - box.getCenter(V3()).y,
            };
            // How far down the head is wide enough to hold a hat. A bulb is narrow on
            // top, and a hat resting on the very tip of it looks like it is hovering.
            const headR = clamp((size.x + size.z) / 4 * 1.02, 0.24, 0.44);
            const topAt = m.position.y + centre.y + out.top;
            let level = topAt - headR * 0.75;
            body.forEach((o) => {
                const at = o.geometry.attributes.position;
                for (let i = 0; i < at.count; i += 1) {
                    v0.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
                    if (v0.y > level && Math.hypot(v0.x - m.position.x - centre.x, v0.z - m.position.z - centre.z) > headR * 0.8) level = v0.y;
                }
            });
            let round = 0;
            body.forEach((o) => {
                const at = o.geometry.attributes.position;
                for (let i = 0; i < at.count; i += 1) {
                    v0.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
                    if (abs(v0.y - level) < 0.07) round = Math.max(round, Math.hypot(v0.x - m.position.x - centre.x, v0.z - m.position.z - centre.z));
                }
            });
            out.headR = round ? clamp(round * 1.03, 0.2, headR) : headR;
            out.sit = out.top - (topAt - level) - headR * 0.16;
            // Loose bits (terminal marks, connection nubs) would hang in the air.
            const near = box.clone().expandByScalar(0.03), loose = [];
            m.traverse((o) => {
                if (!o.isMesh || !o.visible) return;
                if (o.userData.isConnectionPoint || (!o.userData.isSelectionBox && !near.containsPoint(new THREE.Box3().setFromObject(o).getCenter(v0)))) loose.push(o);
            });
            m.quaternion.copy(q);
            m.scale.copy(s);
            m.updateMatrixWorld(true);
            out.loose = loose;
            return out;
        }

        /** Clear floor beside the part, looking in at the board with nobody in front. */
        function findMark(c) {
            const mid = V3();
            cast.forEach((o) => mid.add(o.position));
            mid.divideScalar(cast.length || 1);
            const away = c.position.clone().sub(mid).setY(0);
            if (away.length() < 0.5) away.set(cos(cam.az), 0, sin(cam.az));
            const home = Math.atan2(away.z, away.x);
            let best = null;
            for (let i = 0; i < 16; i++) {
                const a = home + i / 16 * TAU, dir = new THREE.Vector3(cos(a), 0, sin(a));
                const mark = c.position.clone().addScaledVector(dir, 2.7).setY(0);
                let clear = 3;
                cast.forEach((o) => {
                    if (o === c) return;
                    const d = o.position.clone().sub(mark).setY(0), f = clamp(d.dot(dir), -0.4, 9);
                    clear = Math.min(clear, d.sub(dir.clone().multiplyScalar(f)).length());
                });
                const off = abs(Math.atan2(sin(a - home), cos(a - home)));
                const edge = Math.max(abs(mark.x), abs(mark.z)) - (opts.floorHalf || 20) + 1.2;
                const score = clear * 1.4 - off * 0.8 - Math.max(0, edge) * 3;
                if (!best || score > best.score) best = { score, az: a, mark };
            }
            return best;
        }

        /** Each part gets a solo, then (with two or more) they all get up together. */
        const cycleOf = () => cast.length + (cast.length > 1 ? 1 : 0);
        function beginTurn() {
            beginAct();
            const next = nextLine(act.finale ? 'everyone' : act.c.type, said);
            said.push(next);
            if (said.length > 40) said.splice(0, said.length - 40);
            line.textContent = next;
        }
        function beginAct() {
            const cycle = cycleOf(), slot = turn % cycle, round = Math.floor(turn / cycle);
            if (slot === cast.length) return beginFinale(round);
            use(soloRig);
            const c = cast[slot];
            const name = danceFor(c.type, slot + round * 3);
            const spot = findMark(c), size = measure(c);
            const scale = clamp(Math.sqrt((size.w + size.d) / 0.62), 0.82, 1.3);
            act = {
                c, name, size, scale, az: spot.az, mark: spot.mark, homeQ: c.mesh.quaternion.clone(), homeS: c.mesh.scale.clone(),
                face: new THREE.Quaternion().setFromAxisAngle(UP, PI / 2 - spot.az),
                leg: 0.92 * scale, power: opts.powerOf ? opts.powerOf(c.type) : null, others: cast.filter((o) => o !== c),
                headR: size.headR, sweep: turn % 2 ? -1 : 1,
            };
            size.loose.forEach((o) => { o.visible = false; });
            hatSpring.on = false;
            wear(OUTFITS[name]);
            curAct = act;
            if (power) { power.dispose(); power = null; }
            if (act.power && opts.createPower) {
                power = opts.createPower(c.type);
                if (power) { power.group.visible = false; stage.add(power.group); }
            }
        }

        /**
         * The number: everybody stands up where they are, each in their own shoes
         * and hat, and they all do the same steps on the same beat, facing the
         * camera. No powers, no travelling, a little jump in place for the hop.
         */
        function beginFinale(round) {
            if (power) { power.dispose(); power = null; }
            // The solo kit sits this one out.
            Object.values(soloRig.legs).concat(Object.values(soloRig.arms)).forEach((k) => { k.hose.visible = false; (k.shoe || k.hand).visible = false; });
            soloRig.hatHolder.visible = false;
            Object.values(soloRig.shadows).forEach((m) => { m.visible = false; });
            const name = FINALE[round % FINALE.length];
            const az = cam.az, face = new THREE.Quaternion().setFromAxisAngle(UP, PI / 2 - az);
            // Everybody hops in off their seat into a line facing the camera, rows of
            // four at most, the back row in the gaps. Ordered left to right as they
            // stand, so nobody crosses anybody on the way in.
            const mid = V3();
            cast.forEach((c) => mid.add(c.position));
            mid.divideScalar(cast.length).setY(0);
            const across = new THREE.Vector3(-sin(az), 0, cos(az)), toCam = new THREE.Vector3(cos(az), 0, sin(az));
            const order = cast.map((c, i) => ({ i, k: c.position.clone().sub(mid).dot(across) })).sort((p, q) => p.k - q.k);
            // On a phone held upright two to a row fills the screen; four on a wide one.
            const perRow = (camera.aspect || 1) < 0.85 ? 2 : 4;
            // Spaced for the widest of them, arms out, so nobody dances into anybody.
            const sizes = cast.map((c) => measure(c));
            const widest = Math.max(...sizes.map((z) => Math.max(z.w, z.d) * 2 * clamp(Math.sqrt((z.w + z.d) / 0.62), 0.82, 1.3)));
            const rows = Math.ceil(cast.length / perRow), GAP = clamp(widest + 1.1, 1.85, 3.2);
            const marks = [];
            order.forEach((o, n) => {
                const row = n % rows, col = Math.floor(n / rows), inRow = Math.ceil((cast.length - row) / rows);
                // Two to a row: the back pair wider apart, so they show between the front pair.
                const x = perRow === 2 ? (col - (inRow - 1) / 2) * GAP * (row % 2 ? 1.7 : 0.82) : (col - (inRow - 1) / 2) * GAP + (row % 2 ? GAP / 2 : 0);
                marks[o.i] = mid.clone().addScaledVector(across, x)
                    .addScaledVector(toCam, -row * GAP * 0.9 + (rows - 1) * GAP * 0.45);
            });
            const acts = cast.map((c, i) => {
                const size = sizes[i], scale = clamp(Math.sqrt((size.w + size.d) / 0.62), 0.82, 1.3);
                size.loose.forEach((o) => { o.visible = false; });
                const r = troupeRig(i);
                use(r);
                r.hatSpring.on = false;
                wear(OUTFITS[danceFor(c.type, i + round * 3)]);
                scene.add(r.group);
                return {
                    c, name, size, scale, az, mark: marks[i], homeQ: c.mesh.quaternion.clone(), homeS: c.mesh.scale.clone(),
                    face, leg: 0.92 * scale, power: null, others: [], headR: size.headR, sweep: 1,
                    hop: clamp(marks[i].distanceTo(c.position.clone().setY(0)) * 0.28, 0.55, 1.7),
                };
            });
            use(soloRig);
            act = { finale: true, name, acts, az, sweep: round % 2 ? -1 : 1 };
            curAct = null;
        }

        function wear(o) {
            ['L', 'R'].forEach((id) => {
                const l = legs[id];
                while (l.shoe.children.length) l.shoe.remove(l.shoe.children[0]);
                const kit = wardrobe.shoe(o.shoes).clone();
                kit.scale.x = id === 'L' ? -1 : 1;
                l.shoe.add(kit);
                l.cuff = o.cuff;
            });
            while (hatHolder.children.length) hatHolder.remove(hatHolder.children[0]);
            hatHolder.add(wardrobe.hat(o.hat).clone());
        }

        function sendHome(a) {
            if (a && a.finale) {
                a.acts.forEach(sendHome);
                troupe.forEach((r) => { if (r && r.group.parent) r.group.parent.remove(r.group); });
                return;
            }
            if (!a || !a.c.mesh) return;
            a.c.mesh.position.copy(a.c.position);
            a.c.mesh.quaternion.copy(a.homeQ);
            a.c.mesh.scale.copy(a.homeS);
            a.c.mesh.visible = true;
            a.size.loose.forEach((o) => { o.visible = true; });
            a.others.forEach((o) => { if (o.mesh) o.mesh.position.copy(o.position); });
        }

        const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
        const v1 = V3(), v2 = V3(), v3 = V3(), hipV = V3(), ankle = V3(), kneeV = V3(), pole = V3(), bodyAt = V3();
        const shoulderV = V3(), handV = V3(), elbowV = V3(), gx = V3(), gy = V3(), gz = V3(), gm = new THREE.Matrix4();
        let frameDt = 1 / 60;

        function tube(m, a, b, r1, r2) {
            v1.copy(b).sub(a);
            const len = Math.max(0.001, v1.length());
            m.position.copy(a).addScaledVector(v1, 0.5);
            m.quaternion.setFromUnitVectors(UP, v1.divideScalar(len));
            m.scale.set(r1, len, r1);
            return r2;
        }

        /** Draws one frame of the pose at a floor spot, `grow` 0..1 legs out. */
        function drawBody(p, spot, faceQ, grow, hatIn, lieDown, bend) {
            const a = curAct, S = a.scale, H = a.size.h, L = a.leg, sc = SHOE * S;
            const ankleH = 0.34 * sc;
            const stand = ankleH + L * grow + H;
            const headH = a.headR * 0.8;
            const sq = p.sq * (bend ? bend.stretch : 1);
            // Stage frame: +z to the camera, origin on the floor at `spot`.
            const upY = lerp(stand + p.y * L, a.size.sit * sq + headH, p.inv) + spot.y;
            eu.set(p.pitch, p.yaw, p.roll + p.inv * PI);
            qa.setFromEuler(eu);
            // Lean from the hips, not from the middle of the chest.
            v2.set(0, H, 0).applyQuaternion(qa);
            bodyAt.set(p.x * L + (1 - p.inv) * v2.x + (bend ? bend.x : 0), upY + (1 - p.inv) * (v2.y - H), p.z * L + (1 - p.inv) * v2.z);

            const m = a.c.mesh;
            const danceQ = faceQ.clone().multiply(qa).multiply(a.size.stand);
            m.quaternion.copy(a.homeQ).slerp(danceQ, lieDown);
            const k = a.homeS.x, thin = (bend ? bend.thin : 1) / Math.sqrt(sq);
            // The part's own axis that points up when it stands.
            if (a.size.tall) m.scale.set(k * lerp(1, sq, lieDown), k * lerp(1, thin, lieDown), k * lerp(1, thin, lieDown));
            else m.scale.set(k * lerp(1, thin, lieDown), k * lerp(1, sq, lieDown), k * lerp(1, thin, lieDown));
            // `centre` was measured standing; carry it round with the pose.
            v3.copy(a.size.centre).applyQuaternion(qb.copy(a.size.stand).invert()).applyQuaternion(m.quaternion);
            m.position.set(spot.x, 0, spot.z).add(v2.copy(bodyAt).applyQuaternion(faceQ)).sub(v3);
            m.visible = !(bend && bend.hideBody);

            rig.group.position.set(spot.x, 0, spot.z);
            rig.group.quaternion.copy(faceQ);

            const hipOut = Math.min(a.size.w * 0.55, 0.2 * S);
            ['L', 'R'].forEach((id) => {
                const l = legs[id], f = p[id], side = id === 'L' ? -1 : 1;
                hipV.set(side * hipOut, -H * sq * 0.94, 0).applyQuaternion(qa).add(bodyAt);
                const shown = grow > 0.04 && !(bend && bend.hideLegs);
                l.hose.visible = l.shoe.visible = shown;
                shadows[id].visible = shown;
                if (!shown) return;

                // The shoe tips about its toe or its heel, whichever is on the floor.
                eu.set(f.pitch, f.yaw, 0);
                qb.setFromEuler(eu);
                const pivot = (f.pitch >= 0 ? 0.26 : -0.38) * sc;
                v2.set(0, 0, pivot);
                l.shoe.position.set(f.x * L, spot.y + f.y * L, f.z * L)
                    .add(v1.set(sin(f.yaw) * pivot, 0, cos(f.yaw) * pivot))
                    .sub(v2.applyQuaternion(qb));
                l.shoe.quaternion.copy(qb);
                if (p.inv > 0.001 && p.air) {
                    // Upside down the feet are held against the hips, not the floor.
                    const g = p.air[id];
                    v1.set(-g.x * L, -g.y * L - H, g.z * L).applyQuaternion(qa).add(bodyAt);
                    eu.set(-g.pitch * 0.4, 0, 0);
                    const airQ = qa.clone().multiply(qb.setFromEuler(eu));
                    l.shoe.position.lerp(v1, p.inv);
                    l.shoe.quaternion.slerp(airQ, p.inv);
                }
                const s = sc * (0.25 + 0.75 * grow);
                l.shoe.scale.setScalar(s);
                ankle.set(0, 0.44 * s, -0.22 * s).applyQuaternion(l.shoe.quaternion).add(l.shoe.position);

                // Two-bone solve. The knee points where the foot does, a little out.
                const D = ankle.distanceTo(hipV), bone = Math.max(L * 0.53 * Math.max(grow, 0.1), D * 0.5005);
                pole.set(side * 0.35, 0.1, 1).applyQuaternion(l.shoe.quaternion);
                v1.copy(ankle).sub(hipV).divideScalar(D || 1);
                pole.addScaledVector(v1, -pole.dot(v1));
                if (pole.lengthSq() < 1e-4) pole.set(0, 0, 1);
                pole.normalize();
                kneeV.copy(hipV).add(ankle).multiplyScalar(0.5).addScaledVector(pole, Math.sqrt(Math.max(0, bone * bone - D * D / 4)));
                // Into the top of the shoe, so the sock or boot covers the end of the wire.
                l.hose.userData.bend(hipV, kneeV, ankle, 0.05 * S, 0.042 * S);

                const lift = Math.max(0, l.shoe.position.y);
                shadows[id].position.set(l.shoe.position.x, 0.012, l.shoe.position.z);
                shadows[id].rotation.y = f.yaw;
                shadows[id].scale.set(sc * 0.62, 1, sc * 1.25);
                shadows[id].material.opacity = 0.85 * grow * clamp(1 - lift / 0.7, 0, 1);
            });

            // Arms: from the shoulders to wherever the dance has put the hands.
            const armsOn = grow > 0.04 && m.visible && !(bend && (bend.hideLegs || bend.hideBody));
            const reach = L * 0.82 * Math.max(grow, 0.1);
            ['L', 'R'].forEach((id) => {
                const arm = arms[id], side = id === 'L' ? -1 : 1;
                arm.hose.visible = arm.hand.visible = armsOn;
                if (!armsOn) return;
                const want = (p.arms && p.arms[id]) || HANG;
                const sx = side * (a.size.w * 0.9 + 0.02 * S), sy = H * sq * 0.28;
                shoulderV.set(sx, sy, 0).applyQuaternion(qa).add(bodyAt);
                handV.set(side * want.x * L, want.y * L, want.z * L).multiplyScalar(grow);
                if (want.toHat) {
                    // To the brim, on this hand's side, wherever the hat has got to.
                    v3.set(p.hat.x * L + side * a.headR * 0.95 - sx, a.size.sit * sq + p.hat.y * L + a.headR * 0.08 - sy, a.headR * 0.25);
                    handV.lerp(v3, want.toHat);
                }
                handV.applyQuaternion(qa).add(shoulderV);
                v1.copy(handV).sub(shoulderV);
                const D = Math.min(v1.length(), reach * 0.985) || 0.001;
                v1.normalize();
                handV.copy(shoulderV).addScaledVector(v1, D);
                // Elbows out, back and down, like a person's.
                pole.set(side * 0.7, -0.45, -0.55).applyQuaternion(qa);
                pole.addScaledVector(v1, -pole.dot(v1));
                if (pole.lengthSq() < 1e-4) pole.set(0, -1, 0);
                pole.normalize();
                const bone = reach * 0.5;
                elbowV.copy(shoulderV).add(handV).multiplyScalar(0.5).addScaledVector(pole, Math.sqrt(Math.max(0, bone * bone - D * D / 4)));
                arm.hose.userData.bend(shoulderV, elbowV, handV, 0.04 * S, 0.034 * S);
                // The glove carries on from the forearm, back of the hand outward.
                gy.copy(handV).sub(elbowV).normalize();
                gx.set(side, 0, 0).applyQuaternion(qa);
                gz.crossVectors(gx, gy).normalize();
                gx.crossVectors(gy, gz);
                gm.makeBasis(gx, gy, gz);
                arm.hand.quaternion.setFromRotationMatrix(gm);
                if (want.twist) arm.hand.quaternion.multiply(qb.setFromAxisAngle(UP, want.twist));
                arm.hand.position.copy(handV);
                const gs = 0.22 * L * (0.3 + 0.7 * grow);
                arm.hand.scale.set(side * gs, gs, gs);
            });

            // The hat: down onto the head, and it can leave again.
            const off = Math.max(1 - hatIn, bend ? bend.hatOff : 0);
            hatHolder.visible = hatIn > 0.001 && off < 0.999 && (m.visible || off > 0.001);
            const h = p.hat;
            v2.set(h.x * L, a.size.sit * sq, 0).applyQuaternion(qa).add(bodyAt);
            v2.y += h.y * L + off * off * 2.6;
            // A little behind the head and a little bouncy: it is sitting on it, not
            // bolted to it.
            if (!hatSpring.on) { hatSpring.p.copy(v2); hatSpring.v.set(0, 0, 0); hatSpring.on = true; }
            const hk = 240, hd = 2 * Math.sqrt(hk) * 0.42, n = Math.ceil(frameDt / 0.008), h1 = frameDt / n;
            for (let i = 0; i < n; i++) {
                v1.copy(v2).sub(hatSpring.p).multiplyScalar(hk).addScaledVector(hatSpring.v, -hd);
                hatSpring.v.addScaledVector(v1, h1);
                hatSpring.p.addScaledVector(hatSpring.v, h1);
            }
            v1.copy(hatSpring.p).sub(v2);
            const lagMax = 0.16 * a.headR;
            if (v1.length() > lagMax) { v1.setLength(lagMax); hatSpring.p.copy(v2).add(v1); }
            hatHolder.position.copy(hatSpring.p);
            eu.set(0.05, h.spin + off * TAU * 1.5, 0.07 + h.tip + off * 0.8);
            hatHolder.quaternion.copy(qa).multiply(qb.setFromEuler(eu));
            hatHolder.scale.setScalar(a.headR * (1 - 0.35 * off));

            shadows.body.position.set(bodyAt.x, 0.01, bodyAt.z);
            shadows.body.scale.set(a.size.w * 3.4, 1, a.size.d * 3.4);
            shadows.body.material.opacity = 0.5 * lieDown * clamp(1.4 - (bodyAt.y - H) / 3, 0, 1) * (m.visible ? 1 : 0);
            return bodyAt;
        }

        const HOLD = rest();

        function drawTurn(s) {
            const a = curAct, H = a.size.h;
            const danceT = s - T_IN, out = danceT - T_DANCE;
            const spot = { x: a.c.position.x, y: 0, z: a.c.position.z };
            const travel = (k) => {
                spot.x = lerp(a.c.position.x, a.mark.x, ease(k));
                spot.z = lerp(a.c.position.z, a.mark.z, ease(k));
                spot.y = (a.hop || 1.15) * sin(PI * clamp(k, 0, 1));
            };
            let pose = HOLD, grow = 1, hatIn = 1, up = 1, bend = null, beat = -1;
            const p = rest();
            pose = p;
            if (s < T_WAKE) {
                // Stands up onto its shoes with a bounce.
                const k = s / T_WAKE;
                grow = clamp(seg(0.12, 0.75, k) + 0.14 * sin(PI * seg(0.6, 1, k)), 0, 1.2);
                up = seg(0, 0.6, k);
                hatIn = 0;
                p.y = -0.32 * arc(0.45, 1, k);
                p.sq = 1 + 0.1 * arc(0.2, 0.7, k) - 0.12 * arc(0.7, 1, k);
            } else if (s < T_WAKE + T_HOP) {
                const k = (s - T_WAKE) / T_HOP;
                travel(seg(0.08, 0.92, k));
                hatIn = 0;
                p.sq = 1 + 0.16 * sin(PI * k);
                p.L.y = p.R.y = 0.2 * sin(PI * k);
                p.y = 0.1 * sin(PI * k);
                p.L.pitch = p.R.pitch = 0.6 * sin(PI * k);
                p.pitch = 0.14 * sin(PI * k);
                const flap = sin(PI * k);
                const up = hand(0.4, 0.15, 0.04);
                p.arms = { L: mix(HANG, up, flap), R: mix(HANG, up, flap) };
            } else if (s < T_IN) {
                // Lands, looks up, and the hat drops onto it.
                const k = (s - T_WAKE - T_HOP) / T_HAT;
                travel(1);
                hatIn = Math.pow(seg(0, 0.72, k), 1.4);
                const land = arc(0, 0.4, k), dip = arc(0.66, 1, k);
                p.y = -0.26 * land - 0.13 * dip;
                p.sq = 1 - 0.13 * land - 0.08 * dip;
                p.pitch = -0.16 * arc(0.1, 0.8, k);
                // Reaches up and settles the hat on.
                const reachUp = arc(0.2, 0.95, k), catchR = hand(0.1, 0.4, 0.15);
                catchR.toHat = reachUp * 0.85;
                p.arms = { L: mix(HANG, hand(0.3, -0.3, 0.1), land), R: mix(HANG, catchR, reachUp) };
                p.arms.R.toHat = catchR.toHat;
            } else if (out < 0) {
                travel(1);
                beat = danceT / BEAT_S;
                const env = seg(0, 1, beat) * (1 - seg(BEATS - 0.7, BEATS, beat));
                const wb = warpBeat(a.power, beat);
                pose = poseAt(a.name, wb, env);
                pose.arms = { L: handAt(a.name, wb, env, pose, -1), R: handAt(a.name, wb, env, pose, 1) };
            } else if (out < T_BOW) {
                // Takes the hat off and bows.
                const k = out / T_BOW, bow = arc(0, 1, k);
                travel(1);
                p.pitch = 0.62 * bow;
                p.y = -0.12 * bow;
                p.hat.y = 0.28 * bow; p.hat.x = 0.55 * bow; p.hat.tip = -0.9 * bow;
                p.R.z = 0.05 - 0.28 * bow; p.R.pitch = 0.6 * bow;
                // Hat off with the right hand, the left one tucked across.
                const doffK = seg(0, 0.35, k) * (1 - seg(0.8, 1, k)), doff = mix(HANG, hand(0.2, 0.3, 0.2), doffK);
                doff.toHat = doffK;
                p.arms = { L: mix(HANG, hand(-0.08, -0.22, 0.28), bow), R: doff };
            } else {
                const k = (out - T_BOW) / T_HOME;
                travel(1 - seg(0.05, 0.7, k));
                hatIn = 1 - seg(0.05, 0.4, k);
                grow = 1 - seg(0.68, 0.98, k);
                up = 1 - seg(0.7, 1, k);
                p.sq = 1 + 0.12 * arc(0.05, 0.7, k);
                p.L.pitch = p.R.pitch = 0.5 * arc(0.05, 0.7, k);
                // A wave goodbye on the way home.
                const by = arc(0, 0.7, k), wv = hand(0.3, 0.55, 0.08);
                wv.twist = 0.5 * sin(k * TAU * 3);
                p.arms = { L: HANG, R: mix(HANG, wv, by) };
                p.arms.R.twist = wv.twist * by;
            }

            let pow = -1;
            if (power) {
                const [from, to] = POWER_BEATS[a.power] || [6, 12];
                pow = beat >= 0 ? (beat - from) / (to - from) : -1;
                power.group.visible = pow > 0 && pow < 1;
                if (power.group.visible) bend = power.update(pow, s, H);
            }
            // It rises off the bench as the legs come out, and sinks back in.
            const body = drawBody(pose, spot, a.face, grow, hatIn, up, bend);
            if (up < 1) a.c.mesh.position.lerp(a.c.position, 1 - up);
            if (power && power.group.visible) {
                power.group.position.copy(body);
                power.group.userData.floorY = -body.y;
                power.group.quaternion.identity();
                if (a.power === 'warp') power.group.position.x = 0;
            }
            // The transfunctioner's gift: everybody dances, nobody can say why.
            // The nova core's: nothing on the board weighs anything.
            const all = (a.power === 'transfunction' || a.power === 'gravity') && pow > 0 && pow < 1 ? seg(0, 0.08, pow) * (1 - seg(0.92, 1, pow)) : 0;
            a.others.forEach((o, i) => {
                if (!o.mesh || (a.power !== 'transfunction' && a.power !== 'gravity')) return;
                o.mesh.position.copy(o.position);
                o.mesh.position.y += all * (a.power === 'gravity'
                    ? 0.9 + 0.3 * sin(beat * 0.7 + i * 1.3)
                    : 0.55 * abs(sin(beat * PI + (i % 2) * PI / 2)));
            });
            return { body, spot, beat };
        }

        function frame(now, dt, info) {
            const a = act, dance = clamp((t - T_IN) / T_DANCE, 0, 1), leaving = t > T_IN + T_DANCE + T_BOW * 0.8;
            // Where the shot wants to be. Everything chases it, so there are no cuts.
            const aspect = camera.aspect || 1, tan = Math.tan(38 * PI / 360);
            const close = 1 - 0.13 * sin(PI * dance) - 0.08 * seg(0.82, 1, dance);
            let want, centre = null;
            if (a.finale) {
                // The whole line in shot, a little lower, swinging slowly across it.
                centre = V3();
                a.acts.forEach((o) => centre.add(o.mark));
                centre.divideScalar(a.acts.length || 1);
                let spread = 0, tall = 0;
                a.acts.forEach((o) => {
                    spread = Math.max(spread, o.mark.distanceTo(centre) + o.leg);
                    tall = Math.max(tall, o.size.h * 2 + o.leg + 0.34 * SHOE * o.scale + o.headR);
                });
                const wide = (spread * 2 + 0.8) / (2 * tan * Math.min(aspect, 1.5)), high = tall * 1.7 / (2 * tan);
                want = {
                    x: centre.x, z: centre.z, y: tall * 0.45,
                    dist: Math.max(wide, high) * 0.8 * (1 - 0.08 * sin(PI * dance)) * (leaving ? 1.08 : 1),
                    az: a.az + a.sweep * lerp(-0.22, 0.22, ease(dance)),
                    el: lerp(0.24, 0.12, sin(PI * dance)) + 0.04,
                    fov: 38,
                };
            } else {
                const tall = a.size.h * 2 + a.leg + 0.34 * SHOE * a.scale + a.headR;
                const wide = (2.5 + a.leg * 0.5) / (2 * tan * Math.min(aspect, 1.5)), high = tall * 1.55 / (2 * tan);
                want = {
                    x: lerp(a.mark.x, a.mark.x + (info.body.x * sin(a.az)), 0.85),
                    z: lerp(a.mark.z, a.mark.z - (info.body.x * cos(a.az)), 0.85),
                    y: tall * 0.47,
                    dist: Math.max(wide, high) * close * (leaving ? 1.12 : 1),
                    az: a.az + a.sweep * lerp(-0.5, 0.42, ease(dance)),
                    el: lerp(0.3, 0.09, sin(PI * clamp(dance * 1.1, 0, 1))) + 0.05,
                    fov: 38,
                };
            }
            // Critically damped, so it eases away from rest as well as into it: a
            // plain chase starts at full speed and lurches at every hand-over.
            want.az = cam.az + Math.atan2(sin(want.az - cam.az), cos(want.az - cam.az));
            const w = t < T_IN + 1 ? 2.6 : 3.4, fade = Math.exp(-w * dt);
            const chase = (o, key, goal, id) => {
                const v = cam.v[id] || 0, off = o[key] - goal, m = (v + w * off) * dt;
                o[key] = goal + (off + m) * fade;
                cam.v[id] = (v - w * m) * fade;
            };
            for (const axis of ['x', 'y', 'z']) chase(cam.at, axis, want[axis], axis);
            for (const key of ['dist', 'az', 'el', 'fov']) chase(cam, key, want[key], key);
            camera.position.set(
                cam.at.x + cam.dist * cos(cam.el) * cos(cam.az), cam.at.y + cam.dist * sin(cam.el), cam.at.z + cam.dist * cos(cam.el) * sin(cam.az));
            camera.fov = cam.fov;
            camera.lookAt(cam.at);
            // Centre the dancer in the part of the screen the app is not using.
            const ins = opts.getInsets ? opts.getInsets() : null, el = opts.getCanvas && opts.getCanvas();
            if (ins && el && el.clientHeight) {
                const W = el.clientWidth, Hh = el.clientHeight;
                camera.setViewOffset(W, Hh, ((ins.right || 0) - (ins.left || 0)) / 2, ((ins.bottom || 0) - (ins.top || 0)) / 2, W, Hh);
            }
            camera.updateProjectionMatrix();

            // House lights down, spot up. Values only: adding or removing a light
            // would rebuild every material and stall the first touch.
            const lit = clamp(cam.lit = lerp(cam.lit || 0, 1, 1 - Math.exp(-dt * 1.8)), 0, 1);
            const beatHit = info.beat >= 0 ? hit(info.beat) : 0;
            saved.lights.forEach((l, i) => {
                if (!l.o.position || i > 1 || !l.o.isDirectionalLight) return;
                // Key over the camera's shoulder, the other one as a rim from behind.
                const s = i ? PI + 0.7 : 0.6;
                v1.set(cos(cam.az + s) * 9, i ? 6 : 8, sin(cam.az + s) * 9);
                l.o.position.lerpVectors(l.p, v1, lit);
                l.o.intensity = lerp(l.i, i ? l.i * 1.7 : l.i * 0.92, lit);
            });
            if (centre) {
                stage.position.set(centre.x, 0, centre.z);
                stage.quaternion.identity();
                pool.position.set(0, 0.008, 0);
                const r = cam.dist * tan * 1.6;
                pool.scale.set(r, 1, r);
                info.body.set(0, 0, 0);
            } else {
                pool.position.set(info.body.x, 0.008, 0);
                pool.scale.set(4.6, 1, 4.6);
            }
            pool.material.opacity = lit * (0.52 + 0.16 * beatHit);
            beam.position.set(info.body.x * 0.6, 0, 0);
            beam.material.opacity = centre ? 0 : lit * (0.065 + 0.03 * beatHit);
            veil.style.opacity = String(Math.round(lit * 100) / 100);
            // The line sits along the top edge of the free view, clear of the app's bars.
            const sayK = seg(T_IN + 0.3, T_IN + 0.8, t) * (1 - seg(T_IN + T_DANCE - 0.5, T_IN + T_DANCE + 0.1, t));
            line.style.opacity = String(Math.round(lit * sayK * 100) / 100);
            if (ins) {
                const box = (ins.top || 0) + 'px ' + (ins.right || 0) + 'px ' + (ins.left || 0) + 'px';
                if (line.dataset.box !== box) {
                    line.dataset.box = box;
                    line.style.setProperty('--top', (ins.top || 0) + 'px');
                    line.style.setProperty('--right', (ins.right || 0) + 'px');
                    line.style.setProperty('--left', (ins.left || 0) + 'px');
                }
            }
            if (el && el.clientHeight) {
                v1.set(cam.at.x, cam.at.y, cam.at.z).project(camera);
                const px = Math.round((v1.x * 0.5 + 0.5) * el.clientWidth), py = Math.round((-v1.y * 0.5 + 0.5) * el.clientHeight);
                const at = px + 'px ' + py + 'px';
                if (veil.dataset.at !== at) {
                    veil.dataset.at = at;
                    veil.style.setProperty('--at', at);
                }
            }
        }

        function start(components, now, view) {
            cast = components.filter((c) => c && c.mesh && c.position);
            if (!cast.length) return false;
            saved = { fov: camera.fov, lights: [] };
            scene.children.forEach((o) => { if (o.isLight) saved.lights.push({ o, i: o.intensity, p: o.position.clone() }); });
            const d = camera.position.clone().sub(view.target);
            cam.at.copy(view.target);
            cam.dist = d.length();
            cam.az = Math.atan2(d.z, d.x);
            cam.el = Math.asin(clamp(d.y / (d.length() || 1), -1, 1));
            cam.fov = camera.fov;
            cam.lit = 0;
            cam.v = {};
            turn = 0; t = 0; prev = now; running = true;
            scene.add(stage);
            stage.visible = true;
            if (opts.overlayParent) { opts.overlayParent.appendChild(veil); opts.overlayParent.appendChild(line); }
            beginTurn();
            return true;
        }

        function update(now) {
            if (!running) return;
            const dt = clamp((now - prev) / 1000, 0, 0.1);
            prev = now;
            frameDt = Math.max(dt, 1 / 240);
            t += dt;
            if (t >= T_TURN) {
                sendHome(act);
                t -= T_TURN;
                turn += 1;
                beginTurn();
            }
            if (act.finale) {
                const each = act.acts.map((a, i) => { use(troupe[i]); curAct = a; return drawTurn(t); });
                use(soloRig);
                curAct = null;
                frame(now, dt, { body: V3(), beat: each[0] ? each[0].beat : -1, each });
            } else {
                use(soloRig);
                curAct = act;
                frame(now, dt, drawTurn(t));
            }
        }

        function stop() {
            if (!running) return;
            running = false;
            sendHome(act);
            if (power) { power.dispose(); power = null; }
            saved.lights.forEach((l) => { l.o.intensity = l.i; l.o.position.copy(l.p); });
            camera.fov = saved.fov;
            camera.clearViewOffset();
            camera.updateProjectionMatrix();
            scene.remove(stage);
            troupe.forEach((r) => { if (r && r.group.parent) r.group.parent.remove(r.group); });
            stage.visible = false;
            veil.style.opacity = '0';
            if (veil.parentNode) veil.parentNode.removeChild(veil);
            line.style.opacity = '0';
            if (line.parentNode) line.parentNode.removeChild(line);
            act = null;
            cast = [];
        }

        return {
            start, update, stop,
            get running() { return running; },
            /**
             * The show's beat as one running count for the music: a whole multiple
             * of 4 wherever a dance starts. null while the show is off.
             */
            get beat() { return running ? turn * TURN_BEATS + (t - T_IN) / BEAT_S : null; },
            /** For tests and captures: who is on, what they are doing, how far in. */
            get now() {
                if (!act) return null;
                if (act.finale) return { type: 'everyone', dance: act.name, turn, t, power: null, cast: cast.length, line: line.textContent };
                return { type: act.c.type, dance: act.name, turn, t, power: act.power, cast: cast.length, line: line.textContent };
            },
            /** Jumps to a moment, so a probe need not sit through the whole round. */
            seek(toTurn, toT) {
                if (!running) return;
                sendHome(act);
                turn = toTurn; t = toT;
                beginTurn();
            },
        };
    }

    return { create, poseAt, handAt, ARMS, HANG, FINALE, LINES, nextLine, danceFor, warpBeat, rest, DANCES, OUTFITS, ROSTER, OWN_DANCE, POWER_BEATS, BEATS, BEAT_S, T_IN, T_TURN, TURN_BEATS, createWardrobe };
});

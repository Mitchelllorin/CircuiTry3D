/**
 * The idle show's music: a hip hop beat played by the app itself, locked to the
 * dancers' own beat clock, so every step lands on a kick or a snare.
 *
 * Nothing is downloaded and nothing is licensed: every sound is made here with
 * the Web Audio API (oscillators and filtered noise), so the beat is the app's
 * own and ships with it. Same file in every app of the family.
 *
 *   const music = ShowBeat.create({ beatNow: () => show.beat, volume: () => 0.7 });
 *   music.start();   // when the show starts
 *   music.stop();    // any touch, or the show ends
 *
 * beatNow() returns the dance's beat as a running number (0, 0.5, 1 ...), or
 * null when there is nothing to keep time with. Bar 1 of the loop falls on
 * every whole multiple of 4.
 *
 * Volume 0 is off. The device's own mute and volume still apply on top, as for
 * any sound. A browser only lets a page make sound after someone has touched
 * it, so ShowBeat.unlock() runs on the first touch or key press it sees.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    (typeof window !== 'undefined' ? window : globalThis).ShowBeat = api;
})(this, function () {
    'use strict';

    // ── The pattern ─────────────────────────────────────────────────────────
    // 16 steps to a bar (sixteenth notes), 4 bars to the loop.
    //   kick  boom on 1, a push on the "a" of 2, and the 3
    //   snare 2 and 4, with a ghost before the 4 in the last bar
    //   hats  eighths, swung, an open hat at the end of every other bar
    const KICK = [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0];
    const KICK_FILL = [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
    const SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
    const SNARE_FILL = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0.35, 1, 0, 0, 0.3];
    const HAT = [1, 0, 0.55, 0, 1, 0, 0.55, 0, 1, 0, 0.55, 0, 1, 0, 0.55, 0];
    // Bass: [step, semitones from A1, length in steps]. A minor, i - VI - VII - v.
    const BASS = [
        [[0, 0, 3], [7, 0, 2], [10, 0, 3], [14, 3, 2]],
        [[0, -4, 3], [7, -4, 2], [10, -4, 4]],
        [[0, -2, 3], [7, -2, 2], [10, -2, 3], [14, 0, 2]],
        [[0, -5, 3], [7, -5, 2], [10, -5, 2], [13, -2, 3]],
    ];
    // Keys: soft minor-seventh chords on the 1 and the "and" of 2, one per bar.
    const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];
    const STABS = [0, 6];
    const A1 = 55; // Hz
    const SWING = 0.16; // of a sixteenth, on the off sixteenths

    const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

    let sharedCtx = null;
    function audioContext() {
        if (sharedCtx) return sharedCtx;
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return null;
        try { sharedCtx = new AC({ latencyHint: 'playback' }); } catch (e) { try { sharedCtx = new AC(); } catch (e2) { sharedCtx = null; } }
        return sharedCtx;
    }

    /** Lets sound start later. Call from a touch or key press. */
    function unlock() {
        const ctx = audioContext();
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }

    let noiseBuf = null;
    function noise(ctx) {
        if (noiseBuf) return noiseBuf;
        noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        let seed = 12345;
        for (let i = 0; i < d.length; i++) {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            d[i] = (seed / 0x3fffffff) - 1;
        }
        return noiseBuf;
    }

    function create(opts) {
        const beatNow = opts.beatNow;
        const volume = opts.volume || (() => 0.7);
        let beatSeconds = opts.beatSeconds || 0.52;
        let ctx = null, bus = null, timer = null, lastStep = null, playing = false;

        function env(g, t, peak, attack, decay) {
            g.gain.cancelScheduledValues(t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(peak, t + attack);
            g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
        }

        function kick(t, v) {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'sine';
            o.frequency.setValueAtTime(140, t);
            o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
            env(g, t, 0.95 * v, 0.003, 0.42);
            o.connect(g).connect(bus);
            o.start(t); o.stop(t + 0.5);
            // The beater: a short click on top.
            const c = ctx.createBufferSource(), cf = ctx.createBiquadFilter(), cg = ctx.createGain();
            c.buffer = noise(ctx);
            cf.type = 'bandpass'; cf.frequency.value = 3200; cf.Q.value = 0.8;
            env(cg, t, 0.18 * v, 0.001, 0.02);
            c.connect(cf).connect(cg).connect(bus);
            c.start(t, 0, 0.04);
        }

        function snare(t, v) {
            const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
            n.buffer = noise(ctx);
            hp.type = 'highpass'; hp.frequency.value = 1400;
            env(g, t, 0.5 * v, 0.002, 0.2);
            n.connect(hp).connect(g).connect(bus);
            n.start(t, 0.1, 0.3);
            const o = ctx.createOscillator(), og = ctx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(210, t);
            o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
            env(og, t, 0.35 * v, 0.002, 0.11);
            o.connect(og).connect(bus);
            o.start(t); o.stop(t + 0.2);
        }

        function hat(t, v, open) {
            const n = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
            n.buffer = noise(ctx);
            hp.type = 'highpass'; hp.frequency.value = 7600;
            env(g, t, (open ? 0.16 : 0.12) * v, 0.001, open ? 0.24 : 0.035);
            n.connect(hp).connect(g).connect(bus);
            n.start(t, 0.2, open ? 0.3 : 0.06);
        }

        function bass(t, semis, len) {
            const f = A1 * Math.pow(2, semis / 12);
            const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
            o.type = 'sine'; o.frequency.value = f;
            o2.type = 'sawtooth'; o2.frequency.value = f;
            const g2 = ctx.createGain(); g2.gain.value = 0.18;
            lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 2;
            const dur = Math.max(0.12, len * beatSeconds / 4);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.55, t + 0.01);
            g.gain.setValueAtTime(0.55, t + dur * 0.7);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g); o2.connect(g2).connect(g);
            g.connect(lp).connect(bus);
            o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
        }

        function chord(t, notes) {
            const lp = ctx.createBiquadFilter(), g = ctx.createGain();
            lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.5);
            env(g, t, 0.07, 0.008, 0.55);
            lp.connect(g).connect(bus);
            notes.forEach((m, i) => {
                const o = ctx.createOscillator();
                o.type = i % 2 ? 'triangle' : 'sine';
                o.frequency.value = midiHz(m);
                o.detune.value = (i - 1.5) * 4;
                o.connect(lp);
                o.start(t); o.stop(t + 0.7);
            });
        }

        function playStep(step, t) {
            const s = ((step % 64) + 64) % 64, bar = Math.floor(s / 16), i = s % 16;
            const last = bar === 3;
            if ((last ? KICK_FILL : KICK)[i]) kick(t, 1);
            const sn = (last ? SNARE_FILL : SNARE)[i];
            if (sn) snare(t, sn);
            const open = i === 14 && bar % 2 === 1;
            if (open) hat(t, 1, true);
            else if (HAT[i]) hat(t, HAT[i], false);
            BASS[bar].forEach(([at, semis, len]) => { if (at === i) bass(t, semis, len); });
            if (STABS.includes(i)) chord(t, CHORDS[bar]);
        }

        // Looks a little ahead and books every sixteenth that falls in the window,
        // reading the dance's clock each time, so the beat follows the dancers.
        function tick() {
            if (!playing || !ctx) return;
            bus.gain.setTargetAtTime(Math.max(0, Math.min(1, volume())) * 0.8, ctx.currentTime, 0.05);
            const b = beatNow();
            if (b == null || !isFinite(b)) { lastStep = null; return; }
            const stepS = beatSeconds / 4, now = ctx.currentTime, ahead = 0.15;
            const nowStep = b * 4;
            const first = lastStep == null ? Math.ceil(nowStep) : lastStep + 1;
            const until = nowStep + ahead / stepS;
            for (let k = first; k <= until; k++) {
                let at = now + (k - nowStep) * stepS;
                if (k % 2 !== 0) at += SWING * stepS;
                if (at < now - 0.01) continue;
                playStep(k, Math.max(at, now));
                lastStep = k;
            }
            // The clock jumped back (a new dancer, a seek): pick up from here.
            if (lastStep != null && lastStep > until + 8) lastStep = null;
        }

        function start() {
            if (playing) return true;
            if (volume() <= 0) return false;
            ctx = audioContext();
            if (!ctx) return false;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            bus = ctx.createGain();
            bus.gain.value = 0.0001;
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
            bus.connect(comp).connect(ctx.destination);
            bus._comp = comp;
            playing = true;
            lastStep = null;
            timer = setInterval(tick, 25);
            tick();
            return true;
        }

        function stop() {
            if (!playing) return;
            playing = false;
            clearInterval(timer);
            timer = null;
            const b = bus;
            bus = null;
            if (b && ctx) {
                // A quick fade, never a click.
                b.gain.cancelScheduledValues(ctx.currentTime);
                b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
                setTimeout(() => { try { b.disconnect(); b._comp.disconnect(); } catch (e) { /* gone */ } }, 400);
            }
        }

        return { start, stop, setBeatSeconds(seconds) { if (seconds > 0) { beatSeconds = seconds; lastStep = null; } }, get playing() { return playing; }, playStep };
    }

    /** Where the family keeps the sound settings (Settings > Accessibility). */
    function savedVolume() {
        try {
            const s = JSON.parse(localStorage.getItem('circuitry:app-settings') || '{}');
            const a = (s && s.accessibility) || {};
            if (a.showMusic === false) return 0;
            const v = typeof a.soundVolume === 'number' ? a.soundVolume : 70;
            return Math.max(0, Math.min(100, v)) / 100;
        } catch (e) {
            return 0.7;
        }
    }

    return { create, unlock, savedVolume, KICK, SNARE, HAT, BASS, CHORDS };
});

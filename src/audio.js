import * as THREE from "three";
import { AUDIO_CONFIG, AUDIO_ENABLED } from "./constants.js";

// ===== AudioManager (Web Audio API) =====
// - Musik latar: loop prosedural 8 detik (chiptune ringan C-Am-F-G).
// - SFX: cluck (langkah ayam), crash (tabrakan), klakson + dengung mesin
//   POSISIONAL 3D (THREE.PositionalAudio — terdengar dari arah kendaraan).
// - Semua buffer disintesis saat init → nol file audio (kecil & instan).
// - Mulai audio HANYA setelah interaksi pertama pemain (autoplay policy).
// - Pause game: seluruh audio di-suspend; resume: dilanjutkan.
// - Mute: master gain = 0 (musik & sfx ikut sunyi).

class AudioManager {
    constructor() {
        this.listener = null;
        this.context = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
        this.musicSource = null;
        this.engineSource = null;
        this.engineVehicle = null;
        this.hornCooldownUntil = 0;
        this.started = false;
        this.muted = false;
        this.paused = false;
        this.buffers = {};
    }

    // Dipanggil sekali dari interaksi pertama pemain (klik Play).
    // PENTING: memakai AudioContext BERSAMA milik THREE.AudioListener —
    // BUKAN membuat AudioContext kedua. Dulu context terpisah membuat
    // musik (context A) dan suara posisional (context B) hidup paralel —
    // sumber konflik & crash. Satu context untuk semuanya.
    init(listener) {
        if (this.started || !AUDIO_ENABLED) {
            return;
        }
        this.listener = listener;
        this.context = listener.context; // THREE.AudioContext bersama

        this.masterGain = this.context.createGain();
        this.masterGain.gain.value = this.muted ? 0 : AUDIO_CONFIG.masterVolume;
        this.masterGain.connect(this.context.destination);

        this.musicGain = this.context.createGain();
        this.musicGain.gain.value = AUDIO_CONFIG.music.volume;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.context.createGain();
        this.sfxGain.gain.value = 1;
        this.sfxGain.connect(this.masterGain);

        this.buffers.cluck = this.synthesizeCluck();
        this.buffers.crash = this.synthesizeCrash();
        this.buffers.horn = this.synthesizeHorn();
        this.buffers.engine = this.synthesizeEngineLoop();
        this.buffers.music = this.synthesizeMusic(AUDIO_CONFIG.music.loopSeconds);

        // Node posisional PERSISTEN (dibuat sekali): mesin & klakson hanya
        // dipindah posisinya — membuat node baru per event akan bocorkan
        // node panner ke graph audio dan merusak sistem.
        this.engineNode = new THREE.PositionalAudio(this.listener);
        this.engineNode.setBuffer(this.buffers.engine);
        this.engineNode.setRefDistance(AUDIO_CONFIG.engine.refDistance);
        this.engineNode.setRolloffFactor(AUDIO_CONFIG.engine.rolloffFactor);
        this.engineNode.setVolume(AUDIO_CONFIG.sfx.engine);
        this.engineNode.setLoop(true);

        this.hornNode = new THREE.PositionalAudio(this.listener);
        this.hornNode.setBuffer(this.buffers.horn);
        this.hornNode.setRefDistance(AUDIO_CONFIG.horn.refDistance);
        this.hornNode.setRolloffFactor(AUDIO_CONFIG.horn.rolloffFactor);
        this.hornNode.setVolume(AUDIO_CONFIG.sfx.horn);

        this.suspendTimer = null;
        this.started = true;
    }

    resume() {
        if (this.suspendTimer !== null) {
            clearTimeout(this.suspendTimer);
            this.suspendTimer = null;
        }
        if (this.context && this.context.state === "suspended") {
            this.context.resume();
        }
        this.paused = false;
    }

    // Jeda game: audio context di-suspend agar tidak mengonsumsi CPU.
    suspend() {
        this.paused = true;
        if (this.context && this.context.state === "running") {
            this.context.suspend();
        }
    }

    setMuted(muted) {
        this.muted = muted;
        if (this.masterGain) {
            this.masterGain.gain.value = muted ? 0 : AUDIO_CONFIG.masterVolume;
        }
    }

    // Toggle mute — dipakai tombol mute di HUD. Mengembalikan status baru.
    toggleMute() {
        this.setMuted(!this.muted);
        return this.muted;
    }

    // ===== Sintesis buffer =====

    synthesizeCluck() {
        // "Pok" pendek: osc sinus 400→620 Hz + vibrato, decay cepat.
        const sampleRate = 22050;
        const seconds = 0.16;
        const buffer = this.context.createBuffer(1, sampleRate * seconds, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) {
            const t = i / sampleRate;
            const freq = 400 + 220 * Math.min(1, t * 8);
            const envelope = Math.max(0, 1 - t / seconds) ** 2;
            const vibrato = Math.sin(2 * Math.PI * 34 * t) * 0.25;
            data[i] = Math.sin(2 * Math.PI * freq * t + vibrato) * envelope * 0.6;
        }
        return buffer;
    }

    synthesizeCrash() {
        // Noise lowpass + sub thud — hitaman & gemuruh.
        const sampleRate = 22050;
        const seconds = 0.7;
        const buffer = this.context.createBuffer(1, sampleRate * seconds, sampleRate);
        const data = buffer.getChannelData(0);
        let noiseState = 0;
        for (let i = 0; i < data.length; i += 1) {
            const t = i / sampleRate;
            const envelope = Math.max(0, 1 - t / seconds) ** 1.6;
            noiseState = 0.94 * noiseState + (Math.random() * 2 - 1) * 0.06;
            const sub = Math.sin(2 * Math.PI * (68 - 40 * t) * t);
            data[i] = (noiseState * 2.4 + sub * 0.7) * envelope;
        }
        return buffer;
    }

    synthesizeHorn() {
        // Klakson dua nada paralel (400 + 505 Hz) 0.45 detik + vibrato.
        const sampleRate = 22050;
        const seconds = 0.45;
        const buffer = this.context.createBuffer(1, sampleRate * seconds, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) {
            const t = i / sampleRate;
            const attack = Math.min(1, t / 0.02);
            const release = Math.min(1, (seconds - t) / 0.08);
            const vib = 1 + Math.sin(2 * Math.PI * 6 * t) * 0.02;
            const wave =
                Math.sin(2 * Math.PI * 400 * vib * t) * 0.5 +
                Math.sin(2 * Math.PI * 505 * vib * t) * 0.5;
            data[i] = wave * attack * release * 0.5;
        }
        return buffer;
    }

    synthesizeMusic(loopSeconds) {
        // Chiptune 8 detik @ 120 BPM: bass + arpeggio C-Am-F-G, loop mulus.
        const sampleRate = 22050;
        const length = sampleRate * loopSeconds;
        const buffer = this.context.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);

        const chords = [
            [130.81, 164.81, 196.0],  // C
            [110.0, 130.81, 164.81],  // Am
            [87.31, 130.81, 174.61],  // F
            [98.0, 146.83, 196.0],    // G
        ];
        const noteSeconds = loopSeconds / 8;
        for (let i = 0; i < length; i += 1) {
            const t = i / sampleRate;
            const chordIndex = Math.floor(t / (loopSeconds / 4)) % 4;
            const chord = chords[chordIndex];

            // Bass: nada akar, decay per ketukan.
            const beat = (t % noteSeconds) / noteSeconds;
            const bassEnv = Math.max(0, 1 - beat * 2);
            const bass = Math.sin(2 * Math.PI * chord[0] * t) * bassEnv * 0.35;

            // Arpeggio: nada chord bergilir tiap 1/8 ketukan.
            const step = Math.floor((t * 8 / loopSeconds) % 3);
            const noteFreq = chord[step] * 2;
            const noteEnv = Math.max(0, 1 - ((t * 8 / loopSeconds) % 1)) ** 1.5;
            const lead = Math.sin(2 * Math.PI * noteFreq * t) * noteEnv * 0.18;

            data[i] = bass + lead;
        }

        // Crossfade 50ms ujung → awal agar loop tidak "klik".
        const fadeLength = Math.floor(sampleRate * 0.05);
        for (let i = 0; i < fadeLength; i += 1) {
            const t = i / fadeLength;
            data[i] = data[i] * t + data[length - fadeLength + i] * (1 - t);
        }
        return buffer;
    }

    // ===== Pemutaran =====
    playMusic() {
        if (!this.started || this.musicSource) {
            return;
        }
        try {
            const source = this.context.createBufferSource();
            source.buffer = this.buffers.music;
            source.loop = true;
            source.connect(this.musicGain);
            source.start();
            this.musicSource = source;
        } catch (error) {
            console.warn("playMusic gagal:", error);
            this.musicSource = null;
        }
    }

    playCluck() {
        this.playSfxBuffer(this.buffers.cluck, AUDIO_CONFIG.sfx.cluck);
    }

    playCrash() {
        this.playSfxBuffer(this.buffers.crash, AUDIO_CONFIG.sfx.crash);
    }

    // Mulai sesi permainan: batalkan suspend tertunda, pastikan context
    // berjalan, dan mulai musik (sekali saja — guard musicSource).
    startGameplayAudio() {
        if (this.suspendTimer !== null) {
            clearTimeout(this.suspendTimer);
            this.suspendTimer = null;
        }
        this.resume();
        this.paused = false;
        this.playMusic();
    }

    // Hentikan seluruh audio gameplay (menu awal / game over timeout).
    stopGameplayAudio() {
        if (this.suspendTimer !== null) {
            clearTimeout(this.suspendTimer);
            this.suspendTimer = null;
        }
        this.stopEngine();
        if (this.musicSource) {
            this.musicSource.stop();
            this.musicSource = null;
        }
    }

    // Game over: crash diputar, musik & mesin dihentikan, lalu context
    // di-suspend SETELAH crash selesai (tidak memotong suara). Suspend
    // dijadwalkan dan BISA DIBATALKAN oleh resume/start berikutnya.
    gameOverAudio() {
        this.playCrash();
        this.stopEngine();
        if (this.musicSource) {
            this.musicSource.stop();
            this.musicSource = null;
        }
        if (this.suspendTimer !== null) {
            clearTimeout(this.suspendTimer);
        }
        this.suspendTimer = setTimeout(() => {
            this.suspendTimer = null;
            if (this.paused || !this.started) {
                return; // pemain sudah lanjut/mulai lagi — jangan suspend
            }
            if (this.context && this.context.state === "running") {
                this.context.suspend();
            }
        }, 800);
    }

    playSfxBuffer(buffer, volume) {
        if (!this.started || !buffer) {
            return;
        }
        try {
            const source = this.context.createBufferSource();
            source.buffer = buffer;
            const gain = this.context.createGain();
            gain.gain.value = volume;
            source.connect(gain).connect(this.sfxGain);
            source.start();
        } catch (error) {
            console.warn("playSfxBuffer gagal:", error);
        }
    }

    // Klakson posisional: node PERSISTEN dipindah ke posisi kendaraan lalu
    // diputar (dengan cooldown agar tidak mengecam beruntun).
    playHornAt(position) {
        if (!this.started || this.paused || !this.buffers.horn) {
            return;
        }
        const now = this.context.currentTime;
        if (now < this.hornCooldownUntil || this.hornNode.isPlaying) {
            return;
        }
        this.hornCooldownUntil =
            now + AUDIO_CONFIG.horn.cooldownMin +
            Math.random() * AUDIO_CONFIG.horn.cooldownExtra;

        try {
            this.hornNode.position.copy(position);
            this.hornNode.play();
        } catch (error) {
            console.warn("playHornAt gagal:", error);
        }
    }

    // Dengung mesin: node PERSISTEN dipindah ke kendaraan TERDEKAT dari
    // ayam (satu saja — membuat node baru tiap pergantian akan bocorkan
    // node audio & membebani CPU).
    updateEngine(player, vehicles) {
        if (!this.started) {
            return;
        }

        let nearest = null;
        let nearestDistanceSq = Infinity;
        for (const vehicle of vehicles) {
            const dx = vehicle.position.x - player.position.x;
            const dy = vehicle.position.y - player.position.y;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq < nearestDistanceSq) {
                nearestDistanceSq = distanceSq;
                nearest = vehicle;
            }
        }

        if (!nearest) {
            this.stopEngine();
            return;
        }

        this.engineNode.position.copy(nearest.position);
        if (!this.engineNode.isPlaying) {
            try {
                this.engineNode.play();
            } catch (error) {
                console.warn("engineNode.play gagal:", error);
            }
        }
    }

    stopEngine() {
        try {
            if (this.engineNode.isPlaying) {
                this.engineNode.stop();
            }
        } catch (error) {
            console.warn("stopEngine gagal:", error);
        }
    }

    // Dengung mesin: loop noise lowpass + hum 55 Hz + pulse putaran mesin
    // (1,2 detik, crossfade 30ms ujung → awal agar loop mulus).
    // Disintesis SEKALI di init dan dipakai ulang selamanya.
    synthesizeEngineLoop() {
        const sampleRate = 22050;
        const seconds = 1.2;
        const buffer = this.context.createBuffer(1, sampleRate * seconds, sampleRate);
        const data = buffer.getChannelData(0);
        let low = 0;
        for (let i = 0; i < data.length; i += 1) {
            const t = i / sampleRate;
            low = 0.985 * low + (Math.random() * 2 - 1) * 0.015;
            const hum = Math.sin(2 * Math.PI * 55 * t) * 0.35;
            const pulse = Math.sin(2 * Math.PI * 12 * t) * 0.1;
            data[i] = (low * 3 + hum + pulse) * 0.55;
        }
        const fadeLength = Math.floor(sampleRate * 0.03);
        for (let i = 0; i < fadeLength; i += 1) {
            const t = i / fadeLength;
            data[i] = data[i] * t + data[data.length - fadeLength + i] * (1 - t);
        }
        return buffer;
    }
}

export const audioManager = new AudioManager();
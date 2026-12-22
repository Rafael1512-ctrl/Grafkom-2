import * as THREE from "three";

// LoadingManager bersama: melacak progres SEMUA asset (texture + GLTF)
// agar loading screen bisa menampilkan progres terpusat.
export const loadingManager = new THREE.LoadingManager();

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Tambahkan loading screen yang tampil saat asset (texture, model GLTF, dan pohon) sedang dimuat.
// Langkah:
// 1. Buat elemen HTML overlay sederhana (misal div#loading) dengan teks dan progress bar, lalu styling dengan class CSS.
// 2. Gunakan THREE.LoadingManager untuk melacak progres semua loader.
// 3. Update progress bar sesuai onProgress.
// 4. Sembunyikan overlay dan mulai game saat onLoad dipanggil. Tangani onError dengan pesan yang jelas.
// Batasan: gunakan class CSS (bukan inline style) agar mudah dirawat. Desain sederhana tapi rapi dan seimbang.
// Output: file yang dibuat/diubah (HTML, CSS, JS), kode lengkap, penjelasan step-by-step, dan cara menguji (throttle jaringan di DevTools agar loading screen terlihat, dan pastikan game mulai setelah semua asset siap).
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti loading texture yang langsung dipanggil (misal di jalan.js: new THREE.TextureLoader().load("/textures/road.jpg")) dengan sistem preloading terpusat.
// Langkah:
// 1. Cari semua pemanggilan TextureLoader di project.
// 2. Buat modul asset loader (misal assetLoader.js) yang memuat semua texture di awal lewat Promise.all dan menyimpannya di cache (Map).
// 3. Ubah jalan.js, rumput.js, dan file lain agar mengambil texture dari cache, bukan memuat ulang.
// 4. Mulai game setelah semua texture siap.
// Batasan: path texture tetap sama. Jangan ubah tampilan.
// Output: daftar file yang dibuat/diubah, kode lengkap modul loader, penjelasan step-by-step (analogi: seperti menyiapkan bahan masakan sebelum mulai memasak), dan cara menguji (tidak ada error 404, game mulai setelah texture siap).
// Daftar texture yang di-preload sebelum game dimulai.
// Path tetap sama seperti pemanggilan lama.
const TEXTURE_URLS = ["/textures/road.jpg"];

// Cache: url -> THREE.Texture. Texture dibuat sekali saja; gambar terisi
// otomatis begitu selesai dimuat, sehingga komponen bisa memakainya kapan pun.
const textureCache = new Map();

const loader = new THREE.TextureLoader(loadingManager);

function loadTexture(url) {
    const texture = loader.load(url, undefined, undefined, () => {
        console.warn(`Gagal memuat texture: ${url}`);
    });
    configureTexture(texture);
    textureCache.set(url, texture);
    return texture;
}

// Pengaturan standar semua texture: sRGB + repeat di kedua sumbu.
function configureTexture(texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Jalan dan rumput saat ini warnanya polos dan ada grid. Ganti dengan tekstur yang memberi variasi warna tanpa grid.
// Langkah:
// 1. Cari sumber grid di scene (GridHelper atau tekstur grid) dan hapus jika bukan bagian desain.
// 2. Untuk jalan: gunakan tekstur aspal (atau buat noise procedural via CanvasTexture) dengan sedikit variasi warna.
// 3. Untuk rumput: gunakan tekstur dengan variasi warna hijau yang lembut.
// 4. Atur texture.wrapS dan wrapT = RepeatWrapping, texture.repeat sesuai ukuran tile, dan colorSpace = SRGBColorSpace.
// 5. Tambahkan garis putih jalan sebagai bagian tekstur atau mesh terpisah yang rapi.
// Batasan: jangan ubah lebar jalan atau posisi lajur. Tekstur harus tetap ringan (ukuran maksimal 1024 px).
// Output: file yang diubah, kode lengkap, cara menguji (tidak ada grid di rumput, jalan terlihat seperti aspal), dan penjelasan dengan analogi tekstur kain.
// ===== Tekstur procedural (CanvasTexture) =====
// Aspal & rumput dibuat di canvas 512x512 (di bawah batas 1024 px) dengan
// noise halus — variasi warna lembut tanpa grid, murah di GPU, dan
// repeat-nya seamless karena noise acak tidak punya arah.
const CANVAS_TEXTURE_SIZE = 512;

function createCanvas() {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_TEXTURE_SIZE;
    canvas.height = CANVAS_TEXTURE_SIZE;
    return canvas;
}

// Pseudo-random deterministik agar tekstur identik setiap reload.
function mulberry32(seed) {
    return function random() {
        seed |= 0;
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Cache tekstur procedural (dibuat sekali, dipakai selamanya).
let asphaltTexture = null;
let grassTexture = null;

export function getAsphaltTexture() {
    if (!asphaltTexture) {
        asphaltTexture = configureTexture(generateAsphaltTexture());
    }
    return asphaltTexture;
}

export function getGrassTexture() {
    if (!grassTexture) {
        grassTexture = configureTexture(generateGrassTexture());
    }
    return grassTexture;
}

// Aspal: abu gelap dengan bintik noise halus dan retakan tipis
// supaya tidak terlihat seperti warna polos.
function generateAsphaltTexture() {
    const canvas = createCanvas();
    const context = canvas.getContext("2d");
    const random = mulberry32(20261216);

    context.fillStyle = "#3a3d42";
    context.fillRect(0, 0, CANVAS_TEXTURE_SIZE, CANVAS_TEXTURE_SIZE);

    // Bintik noise halus (grain aspal)
    for (let index = 0; index < 9000; index += 1) {
        const x = random() * CANVAS_TEXTURE_SIZE;
        const y = random() * CANVAS_TEXTURE_SIZE;
        const radius = 0.5 + random() * 1.4;
        const shade = 30 + random() * 50;
        context.fillStyle = `rgba(${shade}, ${shade + 3}, ${shade + 7}, 0.16)`;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }

    // Retakan halus (garis tipis semi-gelap acak)
    for (let index = 0; index < 14; index += 1) {
        context.strokeStyle = `rgba(20, 22, 26, ${0.08 + random() * 0.1})`;
        context.lineWidth = 0.6 + random() * 0.8;
        context.beginPath();
        let x = random() * CANVAS_TEXTURE_SIZE;
        let y = random() * CANVAS_TEXTURE_SIZE;
        context.moveTo(x, y);
        for (let segment = 0; segment < 5; segment += 1) {
            x += (random() - 0.5) * 60;
            y += (random() - 0.5) * 60;
            context.lineTo(x, y);
        }
        context.stroke();
    }

    return new THREE.CanvasTexture(canvas);
}

// Rumput: hijau dasar dengan bercak dua nada hijau lembut + bulu rumput
// pendek — variasi organik tanpa grid.
function generateGrassTexture() {
    const canvas = createCanvas();
    const context = canvas.getContext("2d");
    const random = mulberry32(8686);

    context.fillStyle = "#baf455";
    context.fillRect(0, 0, CANVAS_TEXTURE_SIZE, CANVAS_TEXTURE_SIZE);

    // Bercak besar lembut (nada hijau lebih tua / lebih muda)
    for (let index = 0; index < 46; index += 1) {
        const x = random() * CANVAS_TEXTURE_SIZE;
        const y = random() * CANVAS_TEXTURE_SIZE;
        const radius = 24 + random() * 60;
        const alpha = 0.05 + random() * 0.09;
        const tone = random();
        context.fillStyle = tone > 0.5
            ? `rgba(126, 190, 60, ${alpha})`   // hijau lebih tua
            : `rgba(214, 255, 130, ${alpha})`; // hijau lebih muda
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }

    // Bulu rumput halus (goresan pendek tipis)
    for (let index = 0; index < 1400; index += 1) {
        const x = random() * CANVAS_TEXTURE_SIZE;
        const y = random() * CANVAS_TEXTURE_SIZE;
        const length = 2 + random() * 4;
        const angle = random() * Math.PI;
        context.strokeStyle = `rgba(90, 160, 50, ${0.1 + random() * 0.14})`;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
        context.stroke();
    }

    return new THREE.CanvasTexture(canvas);
}

// Preload semua texture sekaligus; selesaikan Promise ini sebelum
// mengizinkan pemain memulai permainan.
export function preloadTextures() {
    const promises = TEXTURE_URLS.map(
        (url) =>
            new Promise((resolve) => {
                loader.load(url, resolve, undefined, () => resolve());
            })
    );
    return Promise.all(promises);
}

// Ambil texture dari cache; buat (dan mulai muat) jika belum ada.
// Selalu mengembalikan objek texture yang sama untuk url yang sama,
// sehingga tidak ada texture dimuat ulang.
export function getTexture(url) {
    if (!textureCache.has(url)) {
        loadTexture(url);
    }
    return textureCache.get(url);
}
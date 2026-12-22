export const minTileIndex = -45;
export const maxTileIndex = 45;
export const tilesPerRow = maxTileIndex - minTileIndex + 1;
export const tileSize = 30;

const playableMinTileIndex = -15;
const playableMaxTileIndex = 15;

const playerMinX = playableMinTileIndex * tileSize;
const playerMaxX = playableMaxTileIndex * tileSize;
// Ukuran shadow map (menurunkan dari 2048 ke 1024 menghemat GPU ~4x texel)
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Kurangi ukuran shadow map dari 2048x2048 menjadi 1024x1024.
// Langkah:
// 1. Cari di main.js semua pemanggilan light.shadow.mapSize.set(...).
// 2. Ganti ke 1024x1024. Simpan nilainya sebagai konstanta (misal SHADOW_MAP_SIZE) di file config.
// 3. Sesuaikan light.shadow.camera (left, right, top, bottom, near, far) agar area bayangan tetap menutupi area bermain tanpa berlebihan.
// 4. Pastikan bayangan ayam, pohon, dan kendaraan tetap muncul dan tidak terpotong.
// Batasan: jangan ubah posisi light, warna, atau fitur lain.
// Output: file yang diubah dan alasannya, kode perubahan, cara menguji (bandingkan kualitas bayangan dan FPS sebelum-sesudah), dan penjelasan step-by-step dengan analogi sederhana tentang kenapa ukuran shadow map memengaruhi performa.
export const SHADOW_MAP_SIZE = 1024;
// Setengah-lebar area dunia yang harus tertutup shadow camera.
// Area bermain: X dari playerMinX (-22*30) sampai buildingTiles max (32*30),
// Y dari rumput terjauh (-12*30) sampai baris terjauh yang dirender (~+600).
export const SHADOW_CAMERA_EXTENT = 1000;
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti pengecekan collision O(n) di checkVehicleCollision() (main.js) dengan grid-based spatial partitioning.
// Langkah:
// 1. Baca fungsi checkVehicleCollision() dan cara playerBounds serta vehicleBounds dibuat.
// 2. Buat modul spatialGrid.js: bagi area jalan menjadi sel grid berukuran tetap, lalu masukkan setiap kendaraan ke sel berdasarkan posisinya.
// 3. Saat pengecekan, hanya cek kendaraan di sel tempat player berada dan sel sekitarnya.
// 4. Gunakan ukuran sel yang disimpan sebagai konstanta.
// Batasan: hasil deteksi tabrakan harus sama. Jangan ubah logika game over.
// Output: file yang dibuat/diubah, kode lengkap, penjelasan step-by-step (analogi: seperti membagi kota menjadi blok agar mudah mencari alamat), dan cara menguji (player tetap mati saat tertabrak di setiap lajur, dan cek jumlah pengecekan sebelum-sesudah).
// Ukuran sel grid spatial partitioning untuk collision kendaraan (unit dunia).
export const SPATIAL_GRID_CELL_SIZE = 60;

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Perhalus LOD pohon dan bangunan agar level jauh tetap menyerupai model GLTF aslinya, bukan proxy primitif.
// Langkah:
// 1. Periksa sumber geometry/material, skala, pivot, dan threshold pada tiap level LOD.
// 2. Pertahankan model penuh dekat kamera; buat level jauh dari geometry asli dengan SimplifyModifier.
// 3. Cache hasil simplifikasi dan gunakan material serta transform yang konsisten.
// 4. Atur threshold dan hysteresis di LOD_CONFIG.
// 5. Pastikan bangunan mengikuti pola yang sama dan gunakan geometry asli jika simplification gagal.
// Batasan: jangan ubah jumlah/posisi pohon, kualitas dekat player, atau transparansi; pertahankan fitur lain.
// Output: diagnosis, daftar file dan perubahan, penjelasan, serta pengujian transisi LOD dekat/jauh dan anti-flicker.
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Terapkan LOD sederhana untuk pohon dan objek jauh agar detail berkurang saat jarak ke kamera bertambah.
// Langkah:
// 1. Gunakan THREE.LOD untuk objek yang sudah ada (pohon, dan bangunan jika ada).
// 2. Buat minimal dua level: detail tinggi di jarak dekat, detail rendah (atau geometry lebih sederhana) di jarak jauh.
// 3. Simpan jarak threshold di config file.
// 4. Pastikan LOD diupdate di game loop dengan lod.update(camera).
// Batasan: jangan menurunkan kualitas objek di area dekat player.
// Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti foto dengan resolusi tinggi saat dilihat dari dekat dan versi kecil saat dilihat dari jauh), dan cara menguji (jalankan kamera menjauh dan dekat, pastikan transisi tidak mencolok).
// Jarak LOD (Level of Detail): di bawah jarak ini objek memakai model penuh,
// di atasnya beralih ke proxy low-poly. (unit dunia, jarak ke kamera)
// Konfigurasi LOD terpusat. Semua nilai dalam unit dunia (jarak ke kamera).
export const LOD_ENABLED = true; // set false untuk membandingkan tampilan tanpa LOD
export const LOD_CONFIG = {
    // Pohon: 3 level agar transisi detail bertahap, tidak mencolok.
    tree: {
        high: 0,    // jarak 0   : model GLTF penuh (dekat player — kualitas penuh)
        medium: 90, // jarak 90  : model asli disederhanakan ~50% vertex
        low: 260,   // jarak 260 : model asli disederhanakan ~85% vertex
    },
    // Bangunan background: cukup 2 level (jaraknya selalu jauh dari player).
    building: {
        high: 0,    // jarak 0   : model GLTF penuh
        low: 420,   // jarak 420 : model asli disederhanakan
    },
    // Hysteresis: selisih jarak yang harus ditempuh kamera sebelum level
    // berganti lagi, mencegah "berkedip" saat kamera osilasi di batas threshold.
    hysteresis: 8,
};

// Kabut linear (THREE.Fog): menyamarkan ujung peta yang terpotong agar
// menyatu dengan langit. Semua jarak dihitung dari kamera aktif.
// - Kamera ortho berjarak ±520 unit dari player → near 600 menjamin
//   ayam & area dekat 100% bebas kabut.
// - Peta ter-render 20 baris (600 unit) di depan player → ujung peta
//   berada di ±1120 unit; far 1000 membuatnya sudah penuh kabut sebelum
//   terlihat terpotong.

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Tambahkan fog agar ujung jalan tidak terpotong tiba-tiba dan warnanya menyatu dengan langit.
// Langkah:
// 1. Cek apakah scene.fog sudah ada atau sedang dimatikan.
// 2. Gunakan THREE.Fog (linear) atau THREE.FogExp2. Pilih yang paling sesuai dengan jarak pandang game.
// 3. Samakan warna fog dengan warna horizon skybox.
// 4. Simpan warna, near, dan far di config file (FOG_CONFIG).

// Batasan: jangan ubah skybox atau warna lighting. Pastikan fog tidak menghilangkan ayam di area dekat.

// Output: file yang diubah, kode lengkap, cara menguji (ujung jalan menyatu dengan langit, ayam tetap jelas), dan penjelasan dengan analogi kabut pagi.
export const FOG_CONFIG = {
    // Sama dengan warna horizon sky dome (vec3(0.79, 0.91, 0.97) di
    // fragmentShader langit, main.js) → ujung jalan menyatu dengan langit.
    color: 0xc9e8f7,
    near: 600,  // kabut mulai (jarak dari kamera, unit dunia)
    far: 1000,  // kabut penuh — sebelum ujung peta ter-render (~1120)
};

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Warna scene terlalu jenuh dan merata. Atur tone mapping dan color grading ringan.
// Langkah:
// 1. Set renderer.toneMapping = THREE.ACESFilmicToneMapping dan renderer.toneMappingExposure (nilai awal 1.0, sesuaikan).
// 2. Pastikan renderer.outputColorSpace = SRGBColorSpace.
// 3. Tambahkan post-processing ringan (vignette dan sedikit kontras) jika proyek sudah memakai EffectComposer. Jika belum, jelaskan dulu apakah perlu menambahkan dependency baru.
// 4. Simpan nilai exposure dan vignette di config.
// Batasan: jangan ganti library besar tanpa alasan. Jika memasang post-processing, jelaskan dampaknya ke FPS.
// Output: file yang diubah, kode lengkap, cara menguji (bandingkan screenshot sebelum dan sesudah), dan penjelasan dengan analogi filter foto di kamera HP.
// Color grading & post-processing ringan.
// - exposure: kecerahan global (1.0 = netral; naikkan jika hasil terlalu gelap
//   setelah ACES, turunkan jika pucat).
// - vignette: overlay CSS radial-gradient di tepi layar (0 = mati, 0-1 =
//   kekuatan). Dipilih sebagai CSS, bukan EffectComposer, agar 0 biaya GPU
//   render — see penjelasan di main.js.
export const POST_CONFIG = {
    exposure: 1.0,
    vignette: 0.35,
};

// ===== Audio (sound effect & musik latar) =====
// Flag debugging: set false untuk mematikan SELURUH audio tanpa menghapus
// kode — semua pemanggilan audio menjadi no-op (berguna saat debugging).
export const AUDIO_ENABLED = true;
// Semua SFX & musik DISINTESIS prosedural via Web Audio API di audio.js —
// nol file audio (batasan "file tidak terlalu besar" terpenuhi otomatis).
// Jika ingin suara lebih kaya, isi externalFiles dengan path WAV/OGG
// (freesound.org / opengameart.org, lisensi CC0) — file dimuat dan
// menggantikan buffer prosedural.
export const AUDIO_CONFIG = {
    masterVolume: 0.9,
    music: { volume: 0.15, loopSeconds: 8 }, // loop 8 detik @ 120 BPM (C-Am-F-G)
    sfx: {
        cluck: 0.5,   // ayam berjalan (langkah maju)
        crash: 0.85,  // ayam tertabrak
        horn: 0.55,   // klakson kendaraan (posisi 3D)
        engine: 0.35, // dengung mesin terdekat (posisi 3D, volume rendah)
    },
    engine: { refDistance: 70, rolloffFactor: 1 },
    horn: {
        refDistance: 70,
        rolloffFactor: 1,
        triggerDistance: 150,   // klakson saat kendaraan < jarak ini dari ayam
        cooldownMin: 2.5,       // jeda minimum antar klakson (detik)
        cooldownExtra: 3,       // tambahan acak (detik)
    },
    // Path file audio opsional (kosong = pakai sintesis prosedural):
    externalFiles: {
        // cluck: "/audio/cluck.wav",
        // crash: "/audio/crash.wav",
        // horn: "/audio/horn.wav",
        // engine: "/audio/engine-loop.wav",
        // music: "/audio/theme-loop.ogg",
    },
};

// Kepadatan spawn per zona jarak (dari baris player, dalam tile):
// - dekat (0-8 tile): area baca gameplay — paling lega.
// - sedang (9-16 tile): transisi.
// - jauh (>16 tile): latar peta — paling ramai.
// Mengatasi keluhan "belakang ramai, dekat jarang" dengan membalik
// konsentrasi: kepadatan naik seiring jarak, area player tetap bersih.
export const DENSITY_CONFIG = {
    zones: [
        {
            maxDistanceTiles: 8,      // zona berakhir di baris ini (jarak player)
            vehicleCount: 2,          // kendaraan per lajur jalan di zona ini
            treeMin: 4,               // pohon per baris rumput (min)
            treeMax: 6,               // pohon per baris rumput (maks)
        },
        {
            maxDistanceTiles: 16,
            vehicleCount: 3,
            treeMin: 7,
            treeMax: 11,
        },
        {
            maxDistanceTiles: Infinity,
            vehicleCount: 4,
            treeMin: 12,
            treeMax: 18,
        },
    ],
    // Jarak minimum antar kendaraan di satu lajur (unit dunia) — mencegah
    // kendaraan bertumpuk/berhimpit saat spawn (sebelum bergerak).
    vehicleMinGap: 220,
    // Margin minimum kendaraan dari tepi loop jalan.
    vehicleEdgeMargin: 60,
};

// ===== Skala acuan asset (config asset) =====
// Satu tempat untuk semua ukuran model dunia (unit dunia), agar proporsi
// antar kategori konsisten dan mudah disesuaikan. Ayam = acuan utama.
export const ASSET_SCALE_CONFIG = {
    // Player & interaksi
    chicken: 16,               // tinggi ayam (acuan scene)
    // Kendaraan: panjang model (rasio nyata: mobil ≈ 3.6× ayam)
    vehicle: { car: 58, truck: 72 },
    // Vegetasi: tinggi pohon (rasio nyata: pohon jalan ≈ 2.5-3× mobil)
    treeMin: 40,
    treeMax: 50,
    // Bangunan latar: tinggi (lokal kota kecil)
    building: 80,
};

// Gaya visual standar yang dipakai semua kategori (iterasi standardisasi):
// - PBR ringan tanpa normal map (low-poly stylized, warna flat bersih).
// - Mipmap aktif agar tidak berkeri dari jauh.
export const ASSET_STYLE_CONFIG = {
    roughness: 0.85,      // matte — cocok untuk semua gaya low-poly
    metalness: 0,
    normalScale: 0.35,    // normal map diredam kuat (jika ada)
    keepNormalMap: false, // false = normal map dilepas (gaya flat bersih)
    flatShading: true,    // facet terlihat — ciri gaya low-poly Kenney
};
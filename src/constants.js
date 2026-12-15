export const minTileIndex = -45;
export const maxTileIndex = 45;
export const tilesPerRow = maxTileIndex - minTileIndex + 1;
export const tileSize = 30;

const playableMinTileIndex = -15;
const playableMaxTileIndex = 15;

const playerMinX = playableMinTileIndex * tileSize;
const playerMaxX = playableMaxTileIndex * tileSize;
// Ukuran shadow map (menurunkan dari 2048 ke 1024 menghemat GPU ~4x texel)
export const SHADOW_MAP_SIZE = 1024;
// Setengah-lebar area dunia yang harus tertutup shadow camera.
// Area bermain: X dari playerMinX (-22*30) sampai buildingTiles max (32*30),
// Y dari rumput terjauh (-12*30) sampai baris terjauh yang dirender (~+600).
export const SHADOW_CAMERA_EXTENT = 1000;
// Ukuran sel grid spatial partitioning untuk collision kendaraan (unit dunia).
export const SPATIAL_GRID_CELL_SIZE = 60;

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
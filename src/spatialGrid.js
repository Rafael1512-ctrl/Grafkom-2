import { SPATIAL_GRID_CELL_SIZE } from "./constants.js";

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ada geometry atau material yang dibuat di dalam loop atau fungsi yang dipanggil setiap frame. Pindahkan ke luar loop.
// Langkah:
// 1. Cari new THREE.BoxGeometry, PlaneGeometry, MeshLambertMaterial, dan sejenisnya di dalam animate() atau fungsi yang dipanggil per frame.
// 2. Pindahkan ke cache yang dibuat sekali.
// 3. Pastikan dispose() dipanggil hanya saat objek benar-benar dihapus.
// 4. Cek renderer.info.memory sebelum dan sesudah.
// Batasan: tampilan harus sama. Jangan mengubah urutan atau posisi objek.
// Output: daftar temuan (file dan baris), kode perubahan, cara menguji (renderer.info.memory stabil setelah 1 menit bermain), dan penjelasan dengan analogi cetakan kue yang dipakai ulang.
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti pengecekan collision O(n) di checkVehicleCollision() (main.js) dengan grid-based spatial partitioning.
// Langkah:
// 1. Baca fungsi checkVehicleCollision() dan cara playerBounds serta vehicleBounds dibuat.
// 2. Buat modul spatialGrid.js: bagi area jalan menjadi sel grid berukuran tetap, lalu masukkan setiap kendaraan ke sel berdasarkan posisinya.
// 3. Saat pengecekan, hanya cek kendaraan di sel tempat player berada dan sel sekitarnya.
// 4. Gunakan ukuran sel yang disimpan sebagai konstanta.
// Batasan: hasil deteksi tabrakan harus sama. Jangan ubah logika game over.
// Output: file yang dibuat/diubah, kode lengkap, penjelasan step-by-step (analogi: seperti membagi kota menjadi blok agar mudah mencari alamat), dan cara menguji (player tetap mati saat tertabrak di setiap lajur, dan cek jumlah pengecekan sebelum-sesudah).
// Grid-based spatial partitioning untuk mempercepat deteksi tabrakan.
// Area dunia dibagi menjadi sel berukuran tetap (SPATIAL_GRID_CELL_SIZE).
// Setiap frame, kendaraan didaftarkan ke sel berdasarkan posisinya.
// Pengecekan tabrakan hanya menguji kendaraan di sel player dan
// sel tetangganya, bukan seluruh kendaraan di scene.
//
// Optimasi alokasi: Map, bucket array, dan array hasil query DIPERTAHANKAN
// antar frame. clearSpatialGrid() hanya mengosongkan isi bucket (length = 0)
// dan mengembalikan bucket ke pool — tidak ada Map/array/string baru yang
// dialokasikan per frame.

const cellSize = SPATIAL_GRID_CELL_SIZE;
const cells = new Map();

// Pool bucket array agar tidak dialokasikan ulang tiap frame.
const bucketPool = [];

// Array hasil query dipakai ulang (di-reset dengan length = 0).
const queryResult = [];

// Kunci numerik (bukan string `${x}:${y}`) — area dunia kecil sehingga
// cellX * 10000 + cellY unik tanpa tabrakan kunci.
function cellKey(cellX, cellY) {
    return cellX * 10000 + cellY;
}

// Kosongkan grid (dipanggil tiap frame sebelum kendaraan didaftarkan ulang):
// bucket dikembalikan ke pool, map dikosongkan — tanpa alokasi baru.
export function clearSpatialGrid() {
    for (const bucket of cells.values()) {
        bucket.length = 0;
        bucketPool.push(bucket);
    }
    cells.clear();
}

// Daftarkan kendaraan ke sel tempat posisinya berada.
export function insertIntoGrid(vehicle) {
    const cellX = Math.floor(vehicle.position.x / cellSize);
    const cellY = Math.floor(vehicle.position.y / cellSize);
    const key = cellKey(cellX, cellY);

    let bucket = cells.get(key);
    if (!bucket) {
        bucket = bucketPool.pop() || [];
        cells.set(key, bucket);
    }
    bucket.push(vehicle);
}

// Kumpulkan kendaraan di sel player dan 8 sel tetangganya ke array
// hasil yang dipakai ulang. Hasil hanya valid sampai query berikutnya.
export function queryGrid(x, y) {
    const cellX = Math.floor(x / cellSize);
    const cellY = Math.floor(y / cellSize);
    let count = 0;

    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
        for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
            const bucket = cells.get(cellKey(cellX + offsetX, cellY + offsetY));
            if (!bucket) {
                continue;
            }
            for (let index = 0; index < bucket.length; index += 1) {
                queryResult[count] = bucket[index];
                count += 1;
            }
        }
    }

    queryResult.length = count;
    return queryResult;
}
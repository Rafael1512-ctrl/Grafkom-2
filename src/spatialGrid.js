import { SPATIAL_GRID_CELL_SIZE } from "./constants.js";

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
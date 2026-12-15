import { SPATIAL_GRID_CELL_SIZE } from "./constants.js";

// Grid-based spatial partitioning untuk mempercepat deteksi tabrakan.
// Area dunia dibagi menjadi sel berukuran tetap (SPATIAL_GRID_CELL_SIZE).
// Setiap frame, kendaraan didaftarkan ke sel berdasarkan posisinya.
// Pengecekan tabrakan hanya menguji kendaraan di sel player dan
// sel tetangganya, bukan seluruh kendaraan di scene.

const cellSize = SPATIAL_GRID_CELL_SIZE;
let cells = new Map();

function cellKey(cellX, cellY) {
    return `${cellX}:${cellY}`;
}

// Kosongkan grid (dipanggil tiap frame sebelum kendaraan didaftarkan ulang).
export function clearSpatialGrid() {
    cells = new Map();
}

// Daftarkan kendaraan ke sel tempat posisinya berada.
export function insertIntoGrid(vehicle) {
    const cellX = Math.floor(vehicle.position.x / cellSize);
    const cellY = Math.floor(vehicle.position.y / cellSize);
    const key = cellKey(cellX, cellY);

    let bucket = cells.get(key);
    if (!bucket) {
        bucket = [];
        cells.set(key, bucket);
    }
    bucket.push(vehicle);
}

// Kumpulkan kendaraan di sel player dan 8 sel tetangganya.
export function queryGrid(x, y) {
    const cellX = Math.floor(x / cellSize);
    const cellY = Math.floor(y / cellSize);
    const candidates = [];

    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
        for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
            const bucket = cells.get(cellKey(cellX + offsetX, cellY + offsetY));
            if (bucket) {
                for (const vehicle of bucket) {
                    candidates.push(vehicle);
                }
            }
        }
    }

    return candidates;
}
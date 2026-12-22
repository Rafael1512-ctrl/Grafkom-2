import * as THREE from "three";
import { buatMobil } from "./components/mobil.js";
import { buattruk } from "./components/truk.js";

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Terapkan object pooling untuk kendaraan agar tidak dibuat dan dihapus terus-menerus.
// Langkah:
// 1. Cari di main.js bagian pembuatan dan penghapusan kendaraan (vehicles).
// 2. Buat modul vehiclePool.js dengan fungsi acquireVehicle(), releaseVehicle(vehicle), dan prewarm(n).
// 3. Saat kendaraan keluar layar, kembalikan ke pool (visible = false, reset posisi dan kecepatan), jangan dihapus dari scene.
// 4. Saat butuh kendaraan baru, ambil dari pool dulu. Buat baru hanya jika pool kosong.
// Batasan: perilaku gerak dan spawn kendaraan harus sama seperti sebelumnya.
// Output: file yang dibuat/diubah, kode lengkap, penjelasan step-by-step (analogi yang paling jelas), dan cara menguji (tidak ada lonjakan memori di Memory panel, gerak kendaraan normal).
// Object pool kendaraan: Group yang sudah pernah dibuat dipakai ulang
// alih-alih membuat Group + clone model GLTF baru setiap spawn.
// Kendaraan tetap berada di scene (hanya visible = false saat dirilis),
// sehingga tidak ada penghapusan/penambahan object graph yang mahal.

// Dua pool terpisah karena mobil dan truk memakai model berbeda.
const pools = {
    car: [],
    truck: [],
};

function getPool(isTruck) {
    return isTruck ? pools.truck : pools.car;
}

function createVehicle(isTruck) {
    return isTruck ? buattruk() : buatMobil();
}

// Ambil kendaraan dari pool. Buat baru hanya jika pool kosong.
export function acquireVehicle(isTruck) {
    const pool = getPool(isTruck);
    if (pool.length > 0) {
        const vehicle = pool.pop();
        vehicle.visible = true;
        return vehicle;
    }
    return createVehicle(isTruck);
}

// Kembalikan kendaraan ke pool: sembunyikan dan reset keadaan gerak.
// Objek TETAP berada di scene (pemanggil tidak perlu scene.remove).
export function releaseVehicle(vehicle, isTruck) {
    vehicle.visible = false;
    vehicle.position.set(0, 0, 0);
    // Kecepatan tidak tersimpan di objek (pakai konstanta carSpeed global),
    // jadi cukup pastikan tidak ada sisa transform pergerakan.
    vehicle.rotation.x = 0;
    getPool(isTruck).push(vehicle);
}

// Isi pool di awal agar spawn pertama tidak membuat objek baru
// saat game sudah berjalan. n dibagi ~70% mobil / 30% truk,
// mengikuti probabilitas spawn di spawn_vehicles.
export function prewarm(n, scene) {
    const truckCount = Math.round(n * 0.3);
    for (let index = 0; index < n; index += 1) {
        const isTruck = index < truckCount;
        const vehicle = createVehicle(isTruck);
        vehicle.visible = false;
        scene.add(vehicle);
        getPool(isTruck).push(vehicle);
    }
}
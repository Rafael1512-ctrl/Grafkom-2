import * as THREE from "three";
import { tilesPerRow, tileSize } from "../constants.js";
import { getGrassTexture } from "../assetLoader.js";

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Hindari pembuatan geometry dan material baru untuk setiap baris jalan dan rumput. Gunakan ulang yang sudah ada.
// Langkah:
// 1. Cari di jalan.js dan rumput.js tempat new THREE.BoxGeometry / PlaneGeometry / MeshLambertMaterial dipanggil di dalam loop.
// 2. Buat cache (misal sharedGeometries dan sharedMaterials) yang dibuat sekali dan dipakai ulang.
// 3. Pastikan dispose() hanya dipanggil saat objek benar-benar dihapus dan tidak dipakai bersama.
// 4. Pastikan warna dan texture tiap baris tetap sama seperti sebelumnya.
// Batasan: jangan ubah urutan atau posisi baris.
// Output: file yang diubah, kode perubahan, penjelasan step-by-step (analogi: daripada membeli cetakan baru setiap kali membuat kue, pakai cetakan yang sama), dan cara menguji (jumlah geometry/texture di renderer.info sebelum-sesudah, tampilan tetap sama).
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
// Tekstur rumput procedural (512px canvas) — dua nada hijau lembut tanpa grid.
const grassTexture = getGrassTexture();
// Repeat per 2 tile agar bercak rumput terlihat dalam skala nyata.
grassTexture.repeat.set(tilesPerRow / 2, 1);

// Geometri & material rumput dibuat SEKALI dan dipakai ulang semua baris.
const grassGeometryCache = {};
const grassMaterial = new THREE.MeshLambertMaterial({ map: grassTexture });

function getGrassFoundationGeometry() {
    if (!grassGeometryCache.foundation) {
        grassGeometryCache.foundation = new THREE.BoxGeometry(
            tilesPerRow * tileSize,
            tileSize,
            3
        );
    }
    return grassGeometryCache.foundation;
}

export function Rumput(rowIndex) {
    const grass = new THREE.Group();
    grass.position.y = rowIndex * tileSize;

    const foundation = new THREE.Mesh(
        getGrassFoundationGeometry(),
        grassMaterial
    )
    foundation.position.z = -1.5;
    foundation.receiveShadow = true;
    grass.add(foundation);

    return grass;
}

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Gabungkan geometry baris jalan dan rumput yang statis (tidak bergerak) menjadi lebih sedikit mesh untuk mengurangi draw calls.
// Langkah:
// 1. Identifikasi objek yang tidak pernah berubah posisi atau bentuknya setelah dibuat.
// 2. Gunakan BufferGeometryUtils.mergeGeometries (dari three/addons/utils/BufferGeometryUtils.js) untuk menggabungkan tile per baris yang memakai material yang sama.
// 3. Kelompokkan berdasarkan material. Jangan gabungkan objek yang punya material berbeda.
// 4. Pastikan objek yang perlu dideteksi tabrakan atau diinteraksikan tetap bisa diakses.
// Batasan: jangan gabungkan objek yang bergerak (kendaraan, ayam, pohon yang bisa berubah).
// Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti menyatukan beberapa kotak kardus kecil menjadi satu kotak besar agar lebih cepat diangkut), dan cara menguji (jumlah draw calls di renderer.info.render.calls sebelum-sesudah, tampilan sama).
// Geometri baris rumput dalam koordinat dunia untuk digabungkan di map.js.
// Foundation digeser z = -1.5 sesuai mesh asli.
export function createGrassWorldGeometries(rowIndex) {
    const rowY = rowIndex * tileSize;
    const geometries = [];

    const foundation = getGrassFoundationGeometry().clone();
    foundation.translate(0, rowY, -1.5);
    geometries.push(foundation);

    return geometries;
}
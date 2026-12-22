import * as THREE from "three"
import { tilesPerRow,tileSize } from "../constants"
import { getTexture, getAsphaltTexture } from "../assetLoader.js";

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
// Tugas: Ganti loading texture yang langsung dipanggil (misal di jalan.js: new THREE.TextureLoader().load("/textures/road.jpg")) dengan sistem preloading terpusat.
// Langkah:
// 1. Cari semua pemanggilan TextureLoader di project.
// 2. Buat modul asset loader (misal assetLoader.js) yang memuat semua texture di awal lewat Promise.all dan menyimpannya di cache (Map).
// 3. Ubah jalan.js, rumput.js, dan file lain agar mengambil texture dari cache, bukan memuat ulang.
// 4. Mulai game setelah semua texture siap.
// Batasan: path texture tetap sama. Jangan ubah tampilan.
// Output: daftar file yang dibuat/diubah, kode lengkap modul loader, penjelasan step-by-step (analogi: seperti menyiapkan bahan masakan sebelum mulai memasak), dan cara menguji (tidak ada error 404, game mulai setelah texture siap).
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
// Tekstur aspal procedural (512px canvas) — variasi warna halus tanpa grid.
const asphaltTexture = getAsphaltTexture();
// Repeat: sepanjang jalan aspal mengulang per 2 tile agar grain terlihat
// dalam skala nyata; melintang 1× per lebar baris.
asphaltTexture.repeat.set(tilesPerRow / 2, 1);

// Material jalan dibuat SEKALI dan dipakai ulang untuk semua baris jalan.
const roadMaterial = new THREE.MeshLambertMaterial({ map: asphaltTexture });

export function jalan(rowIndex){
    const road = new THREE.Group()
    road.position.y = rowIndex*tileSize

    // Geometri foundation dibuat SEKALI (cache) dan dipakai ulang tiap baris.
    const roadFoundationGeometry = getRoadFoundationGeometry();
    const foundation = new THREE.Mesh(roadFoundationGeometry, roadMaterial)
    foundation.receiveShadow = true;
    road.add(foundation)
    // bikin garis
    const roadLength = tilesPerRow * tileSize;
    const dashLength = tileSize * 0.45;
    const dashGap = tileSize * 0.35;
    const dashWidth = 1.5;

    const dashCount = Math.floor(
        roadLength / (dashLength + dashGap)
    );

    // Geometri & material dash juga dipakai ulang antar baris jalan.
    const dashGeometry = getDashGeometry(dashLength, dashWidth);
    const dashMaterial = getDashMaterial();
    const markings = new THREE.InstancedMesh(
        dashGeometry,
        dashMaterial,
        dashCount
    );
    const matrix = new THREE.Matrix4();

    for (let index = 0; index < dashCount; index += 1) {
        const x = -roadLength / 2
            + dashLength / 2
            + index * (dashLength + dashGap);

        matrix.makeTranslation(x, 0, 0.05);
        markings.setMatrixAt(index, matrix);
    }

    road.add(markings)

    return road
}

// --- Cache geometri/material jalan (dibuat sekali, dipakai semua baris) ---
const roadGeometryCache = {};
const roadMaterialCache = {};

function getRoadFoundationGeometry() {
    if (!roadGeometryCache.foundation) {
        roadGeometryCache.foundation = new THREE.PlaneGeometry(
            tilesPerRow * tileSize,
            tileSize
        );
    }
    return roadGeometryCache.foundation;
}

function getDashGeometry(dashLength, dashWidth) {
    if (!roadGeometryCache.dash) {
        roadGeometryCache.dash = new THREE.PlaneGeometry(dashLength, dashWidth);
    }
    return roadGeometryCache.dash;
}

function getDashMaterial() {
    if (!roadMaterialCache.dash) {
        roadMaterialCache.dash = new THREE.MeshBasicMaterial({
            color: 0xffffff,
        });
    }
    return roadMaterialCache.dash;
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
// Geometri baris jalan dalam koordinat dunia (posisi baris ditanam ke
// vertex) untuk digabungkan menjadi sedikit mesh di map.js.
// Mengembalikan array geometri, satu per material: [foundation, dashes].
// Pemanggil WAJIB meng-clone sebelum transformasi (geometri cache bersama).
export function createRoadWorldGeometries(rowIndex) {
    const roadWidth = tilesPerRow * tileSize;
    const rowY = rowIndex * tileSize;
    const geometries = [];

    // Foundation jalan
    const foundation = getRoadFoundationGeometry().clone();
    foundation.translate(0, rowY, 0);
    geometries.push(foundation);

    // Dash markings sebagai geometri biasa (bukan InstancedMesh)
    const dashLength = tileSize * 0.45;
    const dashGap = tileSize * 0.35;
    const roadLength = roadWidth;
    const dashCount = Math.floor(roadLength / (dashLength + dashGap));

    const dashTemplate = getDashGeometry(dashLength, 1.5);
    const dashPositions = [];

    for (let index = 0; index < dashCount; index += 1) {
        const x = -roadLength / 2 + dashLength / 2 + index * (dashLength + dashGap);
        const dash = dashTemplate.clone();
        dash.translate(x, rowY, 0.05);
        dashPositions.push(dash);
    }

    geometries.push(...dashPositions);
    return geometries;
}
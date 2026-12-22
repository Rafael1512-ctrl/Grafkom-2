import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createRoadWorldGeometries } from "./jalan.js";
import { createGrassWorldGeometries } from "./rumput.js";
import { getTexture, getAsphaltTexture, getGrassTexture } from "../assetLoader.js";
import { tilesPerRow, tileSize } from "../constants.js";

export const metadata = [
    { type: "road", minTiles: 2, maxTiles: 4 },
    { type: "grass", minTiles: 1, maxTiles: 3 },
];

export const map = new THREE.Group();

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Gabungkan geometry baris jalan dan rumput yang statis (tidak bergerak) menjadi lebih sedikit mesh untuk mengurangi draw calls.
// Langkah:
// 1. Identifikasi objek yang tidak pernah berubah posisi atau bentuknya setelah dibuat.
// 2. Gunakan BufferGeometryUtils.mergeGeometries (dari three/addons/utils/BufferGeometryUtils.js) untuk menggabungkan tile per baris yang memakai material yang sama.
// 3. Kelompokkan berdasarkan material. Jangan gabungkan objek yang punya material berbeda.
// 4. Pastikan objek yang perlu dideteksi tabrakan atau diinteraksikan tetap bisa diakses.
// Batasan: jangan gabungkan objek yang bergerak (kendaraan, ayam, pohon yang bisa berubah).
// Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti menyatukan beberapa kotak kardus kecil menjadi satu kotak besar agar lebih cepat diangkut), dan cara menguji (jumlah draw calls di renderer.info.render.calls sebelum-sesudah, tampilan sama).
// Mesh gabungan (satu per material) untuk mengurangi draw calls.
// Masing-masing mesh menampung geometri semua baris yang pernah dibuat.
let mergedRoadFoundation = null;
let mergedRoadDashes = null;
let mergedGrass = null;

// Buffer geometri menunggu digabungkan, dikelompokkan per material.
let pendingRoadFoundations = [];
let pendingRoadDashes = [];
let pendingGrass = [];

// Material gabungan (satu instansi per kelompok) — memakai tekstur
// procedural yang sama dengan baris langsung, agar tampilan konsisten.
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
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti loading texture yang langsung dipanggil (misal di jalan.js: new THREE.TextureLoader().load("/textures/road.jpg")) dengan sistem preloading terpusat.
// Langkah:
// 1. Cari semua pemanggilan TextureLoader di project.
// 2. Buat modul asset loader (misal assetLoader.js) yang memuat semua texture di awal lewat Promise.all dan menyimpannya di cache (Map).
// 3. Ubah jalan.js, rumput.js, dan file lain agar mengambil texture dari cache, bukan memuat ulang.
// 4. Mulai game setelah semua texture siap.
// Batasan: path texture tetap sama. Jangan ubah tampilan.
// Output: daftar file yang dibuat/diubah, kode lengkap modul loader, penjelasan step-by-step (analogi: seperti menyiapkan bahan masakan sebelum mulai memasak), dan cara menguji (tidak ada error 404, game mulai setelah texture siap).
const roadTexture = getTexture("/textures/road.jpg");
roadTexture.repeat.set(tilesPerRow / 2, 1);
const asphaltTexture = getAsphaltTexture();
asphaltTexture.repeat.set(tilesPerRow / 2, 1);
const grassTexture = getGrassTexture();
grassTexture.repeat.set(tilesPerRow / 2, 1);

const mergedRoadMaterial = new THREE.MeshLambertMaterial({ map: asphaltTexture });
const mergedGrassMaterial = new THREE.MeshLambertMaterial({ map: grassTexture });
const mergedDashMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });

let nextRowIndex = 1;
let segmentIndex = 0;

function randomInteger(minimum, maximum) {
    return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

export function initializeMap(startRowIndex = 1) {
    // Reset PENUH state map: buang geometri gabungan lama (geometry milik
    // map — material bersama TIDAK di-dispose), kosongkan buffer merge,
    // lalu bersihkan group. Tanpa ini, restart menumpuk baris lama (tipe
    // acak lama) dengan baris baru (tipe acak baru) di posisi coplanar →
    // z-fighting membuat lajur jalan tampak hijau.
    for (const oldMesh of [mergedRoadFoundation, mergedRoadDashes, mergedGrass]) {
        if (oldMesh) {
            oldMesh.geometry.dispose();
        }
    }
    mergedRoadFoundation = null;
    mergedRoadDashes = null;
    mergedGrass = null;
    pendingRoadFoundations = [];
    pendingRoadDashes = [];
    pendingGrass = [];
    map.clear();
    nextRowIndex = startRowIndex;
    segmentIndex = 0;
}

// Tambah baris dengan mengumpulkan geometri dunia (posisi baris ditanam
// ke vertex), lalu merge per material menjadi sedikit mesh.
export function tambahBaris() {
    const segment = metadata[segmentIndex % metadata.length];
    const tileCount = randomInteger(segment.minTiles, segment.maxTiles);

    for (let index = 0; index < tileCount; index += 1) {
        const rowIndex = nextRowIndex;

        if (segment.type === "road") {
            const [foundation, ...dashes] = createRoadWorldGeometries(rowIndex);
            pendingRoadFoundations.push(foundation);
            pendingRoadDashes.push(...dashes);
        } else {
            pendingGrass.push(...createGrassWorldGeometries(rowIndex));
        }

        nextRowIndex += 1;
    }

    segmentIndex += 1;
    rebuildMergedMeshes();
}

// Gabungkan geometri yang tertunda ke mesh bersama.
// Pola "append": geometri lama tidak dibuang, hanya mesh baru dibuat
// dari seluruh buffer (merge + replace). Dipanggil per baris agar
// pertumbuhan peta tetap ter-handle tanpa lag yang menumpuk.
function rebuildMergedMeshes() {
    if (pendingRoadFoundations.length > 0) {
        mergedRoadFoundation = rebuildMesh(
            mergedRoadFoundation,
            pendingRoadFoundations,
            mergedRoadMaterial
        );
        pendingRoadFoundations = [];
    }

    if (pendingRoadDashes.length > 0) {
        mergedRoadDashes = rebuildMesh(
            mergedRoadDashes,
            pendingRoadDashes,
            mergedDashMaterial
        );
        pendingRoadDashes = [];
    }

    if (pendingGrass.length > 0) {
        mergedGrass = rebuildMesh(mergedGrass, pendingGrass, mergedGrassMaterial);
        pendingGrass = [];
    }
}

function rebuildMesh(existingMesh, geometries, material, isLines = false) {
    // Gabungkan geometri lama (yang sudah ada di mesh sebelumnya) dengan
    // yang baru agar mesh tunggal mencakup seluruh peta.
    let allGeometries = geometries;
    if (existingMesh) {
        allGeometries = [existingMesh.geometry, ...geometries];
    }

    const merged = mergeGeometries(allGeometries);

    if (!merged) {
        console.warn("mergeGeometries gagal untuk mesh peta");
        return existingMesh;
    }

    if (existingMesh) {
        existingMesh.geometry.dispose();
        map.remove(existingMesh);
    }

    const mesh = isLines
        ? new THREE.LineSegments(merged, material)
        : new THREE.Mesh(merged, material);

    // Tanah gabungan harus menerima bayangan kendaraan/pohon/ayam,
    // dash & grid garis tidak perlu (dekorasi di atas permukaan).
    if (!isLines) {
        mesh.receiveShadow = true;
    }

    map.add(mesh);
    return mesh;
}

export function renderMapUntil(targetRowIndex) {
    const tileRows = { roadRows: [], grassRows: [] };

    while (nextRowIndex <= targetRowIndex) {
        const segmentType = metadata[segmentIndex % metadata.length].type;
        const firstRowIndex = nextRowIndex;
        tambahBaris();

        const rowIndices = segmentType === "road"
            ? tileRows.roadRows
            : tileRows.grassRows;
        for (let rowIndex = firstRowIndex; rowIndex < nextRowIndex; rowIndex += 1) {
            rowIndices.push(rowIndex);
        }
    }

    return tileRows;
}

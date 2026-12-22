import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/Addons.js';
import { tileSize } from "../constants.js";
import { loadingManager } from "../assetLoader.js";

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Tambahkan loading screen yang tampil saat asset (texture, model GLTF, dan pohon) sedang dimuat.
// Langkah:
// 1. Buat elemen HTML overlay sederhana (misal div#loading) dengan teks dan progress bar, lalu styling dengan class CSS.
// 2. Gunakan THREE.LoadingManager untuk melacak progres semua loader.
// 3. Update progress bar sesuai onProgress.
// 4. Sembunyikan overlay dan mulai game saat onLoad dipanggil. Tangani onError dengan pesan yang jelas.
// Batasan: gunakan class CSS (bukan inline style) agar mudah dirawat. Desain sederhana tapi rapi dan seimbang.
// Output: file yang dibuat/diubah (HTML, CSS, JS), kode lengkap, penjelasan step-by-step, dan cara menguji (throttle jaringan di DevTools agar loading screen terlihat, dan pastikan game mulai setelah semua asset siap).
const loader = new GLTFLoader(loadingManager);

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti pembuatan pohon satu per satu (promise per pohon) dengan THREE.InstancedMesh.
// Langkah:
// 1. Cari loader pohon dan cara setiap pohon dibuat dan diposisikan.
// 2. Load model pohon sekali, lalu buat InstancedMesh dengan jumlah instance sesuai kebutuhan.
// 3. Atur posisi, rotasi, dan skala tiap instance dengan setMatrixAt() dan instanceMatrix.needsUpdate = true.
// 4. Jika pohon punya beberapa mesh atau material, buat InstancedMesh untuk tiap bagian.
// Batasan: pohon yang ditabrak atau di-fade (fitur transparansi) harus tetap bisa dikontrol. Jika perlu, tandai instance yang terhalang atau pisahkan pohon yang perlu transparansi dari yang statis, dan jelaskan keputusanmu.
// Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti mencetak satu stempel yang sama berkali-kali, bukan menggambar ulang setiap kali), dan cara menguji (jumlah draw calls turun, posisi pohon sama seperti sebelumnya).
// Kapasitas maksimum instance pohon. Matrix instance = 16 float = 64 byte,
// jadi 4096 pohon hanya ┬▒256 KB memori CPU.
const TREE_CAPACITY = 4096;

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Terapkan LOD sederhana untuk pohon dan objek jauh agar detail berkurang saat jarak ke kamera bertambah.
// Langkah:
// 1. Gunakan THREE.LOD untuk objek yang sudah ada (pohon, dan bangunan jika ada).
// 2. Buat minimal dua level: detail tinggi di jarak dekat, detail rendah (atau geometry lebih sederhana) di jarak jauh.
// 3. Simpan jarak threshold di config file.
// 4. Pastikan LOD diupdate di game loop dengan lod.update(camera).
// Batasan: jangan menurunkan kualitas objek di area dekat player.
// Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti foto dengan resolusi tinggi saat dilihat dari dekat dan versi kecil saat dilihat dari jauh), dan cara menguji (jalankan kamera menjauh dan dekat, pastikan transisi tidak mencolok).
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
// Field pohon terinstansi: model GLTF di-load SEKALI, tiap mesh bagian
// (batang, daun, dll.) menjadi satu InstancedMesh yang digambar dengan
// matrix berbeda per pohon. Ratusan pohon = hanya sekitar 3-4 draw calls.
const state = {
    ready: false,
    group: null,
    parts: [],   // { mesh: InstancedMesh, baseMatrix: Matrix4 }
    count: 0,    // jumlah pohon aktif
    pending: [], // defs yang datang sebelum template siap
};

const _translation = new THREE.Matrix4();
const _scale = new THREE.Matrix4();
const _instance = new THREE.Matrix4();

export function initTreeField() {
    state.group = new THREE.Group();
    state.group.name = "treeField";

    loader.load(
        "/oak-tree-light.glb",
        (gltf) => {
            const model = gltf.scene;
            model.rotation.x = Math.PI / 2;
            model.updateMatrixWorld(true);

            const bounds = new THREE.Box3().setFromObject(model);
            const size = bounds.getSize(new THREE.Vector3());
            if (size.z <= 0) {
                console.error("Model oak tidak memiliki tinggi yang valid.");
                return;
            }

            // Normalisasi template: tinggi 1 unit, dasar di y=0, terpusat di XZ.
            // Tiap instance lalu cukup di-scale sesuai tinggi pohonnya.
            const unitScale = 1 / size.z;
            const center = bounds.getCenter(new THREE.Vector3());
            model.scale.setScalar(unitScale);
            model.position.set(
                -center.x * unitScale,
                -center.y * unitScale,
                -bounds.min.z * unitScale
            );
            model.updateMatrixWorld(true);

            // Satu InstancedMesh per mesh bagian template (dengan material asli).
            model.traverse((object) => {
                if (!object.isMesh) {
                    return;
                }

                const instanced = new THREE.InstancedMesh(
                    object.geometry,
                    object.material,
                    TREE_CAPACITY
                );
                instanced.count = 0; // belum ada pohon
                instanced.castShadow = true;
                instanced.receiveShadow = true;
                state.group.add(instanced);
                state.parts.push({
                    mesh: instanced,
                    baseMatrix: object.matrixWorld.clone(),
                });
            });

            state.ready = true;

            // Terapkan semua pohon yang menunggu selama template dimuat.
            for (const def of state.pending) {
                addTree(def);
            }
            state.pending = [];
        },
        undefined,
        (error) => console.error("Gagal memuat model oak:", error)
    );

    return state.group;
}

// Tambah satu pohon ke field. Aman dipanggil sebelum template siap
// Kosongkan seluruh field pohon — dipakai saat restart permainan agar
// instansi lama tidak menumpuk dengan baris peta yang baru.
export function resetTreeField() {
    state.count = 0;
    state.pending = [];
    for (const part of state.parts) {
        part.count = 0;
        part.mesh.count = 0;
        part.mesh.instanceMatrix.needsUpdate = true;
        part.mesh.computeBoundingSphere();
    }
}

// (def dimasukkan queue dan diterapkan begitu loading selesai).
export function addTree({ tileIndex, rowIndex, targetHeight }) {
    if (!state.ready) {
        state.pending.push({ tileIndex, rowIndex, targetHeight });
        return;
    }

    if (state.count >= TREE_CAPACITY) {
        console.warn("Kapasitas pohon tercapai, pohon dilewati.");
        return;
    }

    // Matrix instance = Translasi(posisi pohon) * Scale(tinggi) * Basis(template).
    _translation.makeTranslation(
        tileIndex * tileSize,
        rowIndex * tileSize,
        0
    );
    _scale.makeScale(targetHeight, targetHeight, targetHeight);
    _instance.multiplyMatrices(_translation, _scale);

    for (const { mesh, baseMatrix } of state.parts) {
        const matrix = _instance.clone().multiply(baseMatrix);
        mesh.setMatrixAt(state.count, matrix);
        mesh.instanceMatrix.needsUpdate = true;
    }

    state.count += 1;

    // Aktifkan instance baru di semua part dan perbarui bounding sphere
    // agar frustum culling tetap benar (sekali per penambahan pohon).
    for (const { mesh } of state.parts) {
        mesh.count = state.count;
        mesh.computeBoundingSphere();
    }
}

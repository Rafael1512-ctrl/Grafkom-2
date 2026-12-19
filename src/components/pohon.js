import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/Addons.js';
import { tileSize } from "../constants.js";
import { loadingManager } from "../assetLoader.js";

const loader = new GLTFLoader(loadingManager);

// Kapasitas maksimum instance pohon. Matrix instance = 16 float = 64 byte,
// jadi 4096 pohon hanya ┬▒256 KB memori CPU.
const TREE_CAPACITY = 4096;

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

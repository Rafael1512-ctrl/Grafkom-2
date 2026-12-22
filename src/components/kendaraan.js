import * as THREE from "three";
import { GLTFLoader} from "three/examples/jsm/Addons.js";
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
const loader = new GLTFLoader(loadingManager)
const modelCache = new Map()

function getModel(url){
    if(!modelCache.has(url)) {
        const request = loader.loadAsync(url)
            .then((gltf) => gltf.scene)
            .catch((error) =>{
                modelCache.delete(url);
                throw error;
            })
        modelCache.set(url,request)
    }
    return modelCache.get(url)
}

export function pasangModelKendaraan(group, url, targetLength){
    getModel(url)
        .then((template) =>{
            const model = template.clone(true)
            model.rotation.y = Math.PI / 2;
            model.updateMatrixWorld(true);

            const bounds = new THREE.Box3().setFromObject(model);
            const size = bounds.getSize(new THREE.Vector3());

            if (size.x <= 0) {
                throw new Error(`Ukuran model tidak valid: ${url}`);
            }

            const scale = targetLength / size.x;
            const center = bounds.getCenter(new THREE.Vector3());

            model.scale.setScalar(scale);
            model.position.set(
                -center.x * scale,
                -bounds.min.y * scale,
                -center.z * scale
            )
            model.traverse((object) => {
                if (object.isMesh) {
                    object.castShadow = true;
                    object.receiveShadow = true;
                }
            });
            group.add(model)
        })
        .catch((error) =>{
            console.error(`Gagal memuat kendaraan ${url}:`,error)
        })

        
}
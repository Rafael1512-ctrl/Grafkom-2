import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { loadingManager } from "../assetLoader.js"
import { LOD_ENABLED, LOD_CONFIG } from "../constants.js"
import { SimplifyModifier } from "three/addons/modifiers/SimplifyModifier.js"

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
// Tugas: Tambahkan loading screen yang tampil saat asset (texture, model GLTF, dan pohon) sedang dimuat.
// Langkah:
// 1. Buat elemen HTML overlay sederhana (misal div#loading) dengan teks dan progress bar, lalu styling dengan class CSS.
// 2. Gunakan THREE.LoadingManager untuk melacak progres semua loader.
// 3. Update progress bar sesuai onProgress.
// 4. Sembunyikan overlay dan mulai game saat onLoad dipanggil. Tangani onError dengan pesan yang jelas.
// Batasan: gunakan class CSS (bukan inline style) agar mudah dirawat. Desain sederhana tapi rapi dan seimbang.
// Output: file yang dibuat/diubah (HTML, CSS, JS), kode lengkap, penjelasan step-by-step, dan cara menguji (throttle jaringan di DevTools agar loading screen terlihat, dan pastikan game mulai setelah semua asset siap).
const loader = new GLTFLoader(loadingManager)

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
const simplifier = new SimplifyModifier();
// Cache template hasil simplify per URL+rasio (modifier dijalankan sekali).
const simplifiedTemplateCache = new Map();

// Validasi geometry hasil simplify + hitung boundingSphere/boundingBox
// eksplisit. Tanpa ini frustum culling renderer crash (Sphere.copy membaca
// boundingSphere yang undefined) dan render loop mati setiap frame.
function finalizeSimplifiedGeometry(geometry, fallback) {
    const positions = geometry.attributes?.position;
    if (!positions || positions.count < 3) {
        console.warn("Geometry hasil simplify tidak valid, pakai geometri asli.");
        return fallback;
    }
    for (let index = 0; index < positions.array.length; index += 1) {
        if (!Number.isFinite(positions.array[index])) {
            console.warn("Geometry hasil simplify mengandung NaN, pakai geometri asli.");
            return fallback;
        }
    }
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
}

// Versi sederhana dari model yang sama: klon hierarki, ganti geometry dengan
// hasil SimplifyModifier. Material, pivot, dan proporsi tetap dari model asli.
function buildSimplifiedBuilding(rawScene, ratio) {
    const bare = rawScene.clone(true);
    bare.rotation.set(0, 0, 0);
    bare.position.set(0, 0, 0);
    bare.scale.setScalar(1);

    bare.traverse((object) => {
        if (object.isMesh) {
            const sourceGeometry = object.geometry.clone().toNonIndexed();
            const originalCount = sourceGeometry.attributes.position.count;
            const targetCount = Math.max(
                12,
                Math.floor(originalCount * (1 - ratio))
            );

            try {
                object.geometry = finalizeSimplifiedGeometry(
                    simplifier.modify(sourceGeometry, targetCount),
                    sourceGeometry
                );
            } catch (error) {
                console.warn("SimplifyModifier gagal, pakai geometri asli:", error);
                object.geometry = sourceGeometry;
            }
            object.castShadow = true;
            object.receiveShadow = true;
        }
    });

    return bare;
}

export function buatBangunan(url, targetHeight = 100) {
    const lod = new THREE.LOD()

    loader.load(
        url,
        (gltf) => {
            const model = gltf.scene
            model.rotation.set(Math.PI / 2, Math.PI, 0);
            model.updateMatrixWorld(true)

            const bounds = new THREE.Box3().setFromObject(model)
            const size = bounds.getSize(new THREE.Vector3())

            if (size.z <= 0) {
                console.error(`Tinggi model bangunan tidak valid: ${url}`)
                return
            }

            const scale = targetHeight / size.z
            const center = bounds.getCenter(new THREE.Vector3())

            model.scale.setScalar(scale)
            model.position.set(
                -center.x * scale,
                -center.y * scale,
                -bounds.min.z * scale
            )

            // AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
            // Tugas: Tinjau material dan shader (jika ada custom ShaderMaterial) dan optimalkan yang tidak perlu.
            // Langkah:
            // 1. Cari semua pemanggilan material. Periksa custom ShaderMaterial dan fitur berat seperti PBR, texture, atau transparansi yang tidak perlu.
            // 2. Ganti material berat dengan yang lebih ringan jika hasil visualnya sama.
            // 3. Hilangkan operasi yang tidak dipakai di shader (uniform, varying, perhitungan yang tidak berpengaruh).
            // 4. Set material.transparent hanya untuk objek yang benar-benar transparan.
            // Batasan: jangan turunkan kualitas visual yang terlihat jelas. Jelaskan setiap perubahan visual yang mungkin terjadi.
            // Output: daftar material yang diubah dan alasannya, kode perubahan, penjelasan step-by-step, dan cara menguji dengan screenshot serta FPS.
            model.traverse((object) => {
                if (object.isMesh) {
                    object.castShadow = true
                    object.receiveShadow = true
                }
            })

            if (!LOD_ENABLED) {
                lod.addLevel(model, 0)
                return;
            }

            const { building, hysteresis } = LOD_CONFIG;

            // Level 0: model penuh (dekat)
            lod.addLevel(model, building.high)

            // Level 1 (jauh): versi disederhanakan dari model yang sama.
            const cacheKey = `${url}:0.7`;
            let simplifiedTemplate = simplifiedTemplateCache.get(cacheKey);
            if (!simplifiedTemplate) {
                simplifiedTemplate = buildSimplifiedBuilding(gltf.scene, 0.7);
                simplifiedTemplateCache.set(cacheKey, simplifiedTemplate);
            }

            const low = simplifiedTemplate.clone(true);
            low.rotation.set(Math.PI / 2, Math.PI, 0);
            low.scale.setScalar(scale);
            low.position.set(
                -center.x * scale,
                -center.y * scale,
                -bounds.min.z * scale
            );
            lod.addLevel(low, building.low)

            // Hysteresis agar tidak berkedip di batas jarak.
            lod.levels[1].distance = building.low - hysteresis / 2;
        },
        undefined,
        (error) => console.error(`Gagal memuat bangunan ${url}:`, error)
    )
    
    return lod
}
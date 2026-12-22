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
export const player = new THREE.Group()
const loader = new GLTFLoader(loadingManager)
const walkLegs = []

// Blob shadow: lingkaran gelap semi-transparan di tanah yang selalu
// mengikuti posisi ayam. Cadangan jika shadow map tidak terlihat jelas
// (bayangan lembut untuk objek kecil, murah: 1 draw call).
export const playerBlobShadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20),
    new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
    })
)
playerBlobShadow.rotation.x = -Math.PI / 2;
playerBlobShadow.scale.setScalar(9);
playerBlobShadow.renderOrder = 1; // gambar setelah tanah agar terlihat

export function updateBlobShadowPosition() {
    playerBlobShadow.position.set(
        player.position.x,
        player.position.y,
        0.05
    );
}

export function updateWalkAnimation(progress) {
    const swing = Math.sin(progress * Math.PI * 2) * 0.45
    walkLegs.forEach((leg, index) => {
        leg.rotation.x = index === 0 ? swing : -swing
    })
}

loader.load(
    "/chicken-light.glb",
    (gltf)=> {
        const model = gltf.scene

        // model.rotation.x= (Math.PI / 2)
        model.rotation.set(Math.PI / 2, 0, 0);
        model.updateMatrixWorld(true)

        const bounds = new THREE.Box3().setFromObject(model)
        const size = bounds.getSize(new THREE.Vector3())

        if (size.z <= 0){
            console.error("Model ayam tidak memiliki tinggi yang valid")
            return
        }

        const scale = 16/size.z
        const center = bounds.getCenter(new THREE.Vector3())

        model.scale.setScalar(scale)
        model.position.set(
            -center.x*scale,
            -center.y*scale,
            -bounds.min.z*scale
        )

        // Bayangan: seluruh mesh ayam membuang bayangan ke tanah.
        model.traverse((object) => {
            if (object.isMesh) {
                object.castShadow = true;
                object.receiveShadow = true;
            }
        });

        // AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
        // Tugas: Tinjau material dan shader (jika ada custom ShaderMaterial) dan optimalkan yang tidak perlu.
        // Langkah:
        // 1. Cari semua material yang dipakai. Cek apakah ada ShaderMaterial custom, atau material yang memakai fitur berat (PBR dengan banyak texture, transparan yang tidak perlu).
        // 2. Ganti material berat dengan yang lebih ringan jika hasil visualnya sama (misal MeshStandardMaterial ke MeshLambertMaterial untuk objek yang tidak butuh specular).
        // 3. Hilangkan operasi yang tidak dipakai di shader (uniform, varying, perhitungan yang tidak berpengaruh).
        // 4. Set material.transparent hanya untuk objek yang benar-benar transparan.
        // Batasan: jangan turunkan kualitas visual yang terlihat jelas. Jelaskan setiap perubahan visual yang mungkin terjadi.
        // Output: daftar material yang diubah dan alasannya, kode perubahan, penjelasan step-by-step, dan cara menguji (bandingkan screenshot sebelum-sesudah dan FPS).
        // ===== Perbaikan material ayam =====
        // AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
        // Tugas: Ayam tampak kasar dengan tekstur noisy dan warna kurang rapi. Perbaiki material ayam.
        // Langkah:
        // 1. Cari material yang dipakai model ayam dan cek apakah ada texture berkualitas rendah.
        // 2. Gunakan MeshStandardMaterial dengan roughness sekitar 0.7 sampai 0.9 dan metalness 0.
        // 3. Pastikan texture ayam memakai colorSpace SRGB dan mipmap aktif.
        // 4. Jika texture asli terlalu kasar, turunkan normalScale atau hapus normal map.
        // 5. Warnai kaki ayam dengan warna oranye yang lebih lembut agar tidak terlalu datar.
        // Batasan: jangan ubah animasi ayam atau bentuk model. Warna utama ayam harus tetap sama.
        // Output: file yang diubah, kode perubahan, cara menguji (ayam terlihat lebih halus dan tidak terlalu noisy di jarak dekat dan jauh), dan penjelasan dengan analogi bahan kain dan bulu.
        // Model GLB membawa metallicRoughness texture yang membuat permukaan
        // tampak noisy & kilat tidak konsisten. Kita rapikan:
        // - pastikan MeshStandardMaterial dengan roughness 0.8, metalness 0
        //   (bulu ayam = matte, tidak metalik)
        // - lepas roughnessMap/metalnessMap (sumber noise)
        // - normal map (jika ada) diredam normalScale ke 0.5
        // - base color texture: pastikan sRGB + mipmap aktif (halus dari dekat
        //   maupun jauh)
        const cleanedMaterials = new Set();

        model.traverse((object) => {
            if (!object.isMesh || !Array.isArray(object.material)) {
                return;
            }

            for (const material of object.material) {
                if (cleanedMaterials.has(material)) {
                    continue;
                }
                cleanedMaterials.add(material);

                if (!(material instanceof THREE.MeshStandardMaterial)) {
                    continue;
                }

                material.roughness = 0.8;
                material.metalness = 0;
                material.roughnessMap = null;
                material.metalnessMap = null;
                material.needsUpdate = true;

                const baseColor = material.map;
                if (baseColor) {
                    baseColor.colorSpace = THREE.SRGBColorSpace;
                    baseColor.generateMipmaps = true;
                    baseColor.minFilter = THREE.LinearMipmapLinearFilter;
                    baseColor.magFilter = THREE.LinearFilter;
                    baseColor.needsUpdate = true;
                }

                if (material.normalMap) {
                    material.normalScale.set(0.5, 0.5);
                }
            }
        });

        const facing = new THREE.Group()
        facing.rotation.z = Math.PI
        facing.add(model)

        // Kaki ayam: oranye lembut dengan PBR standar — roughness 0.75
        // memberi kilat lembut kaki ayam (bukan datar, bukan mengkilap).
        const legMaterial = new THREE.MeshStandardMaterial({
            color: 0xf0b452,
            roughness: 0.75,
            metalness: 0,
        })
        for (const x of [-2, 2]) {
            const leg = new THREE.Group()
            leg.position.set(x, 0, 4)

            const shin = new THREE.Mesh(
                new THREE.CylinderGeometry(0.55, 0.7, 4, 8),
                legMaterial
            )
            shin.rotation.x = Math.PI / 2
            shin.position.z = -2
            leg.add(shin)

            const foot = new THREE.Mesh(
                new THREE.SphereGeometry(0.75, 8, 6),
                legMaterial
            )
            foot.scale.set(1, 1.8, 0.55)
            foot.position.set(0, -0.5, -3.55)
            leg.add(foot)

            facing.add(leg)
            walkLegs.push(leg)
        }

        // Kaki ayam juga membuang bayangan.
        for (const object of walkLegs) {
            object.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                }
            });
        }

        player.add(facing)
    },
    undefined,
    (error) =>{
        console.error("Gagal memuat model ayam :", error)
    }
)

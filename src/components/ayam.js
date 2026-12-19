import * as THREE from "three";
import { GLTFLoader} from "three/examples/jsm/Addons.js";
import { loadingManager } from "../assetLoader.js";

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

        // ===== Perbaikan material ayam =====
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

import * as THREE from "three";
import { GLTFLoader} from "three/examples/jsm/Addons.js";
import { loadingManager } from "../assetLoader.js";

export const player = new THREE.Group()
const loader = new GLTFLoader(loadingManager)
const walkLegs = []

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
        const facing = new THREE.Group()
        facing.rotation.z = Math.PI
        facing.add(model)

        // MeshLambertMaterial: kaki ayam hanya butuh warna + diffuse lighting.
        // MeshStandardMaterial (PBR) lebih berat (perhitungan specular GGX +
        // envmap hooks) padahal tanpa metalness/envMap hasil visualnya sama.
        const legMaterial = new THREE.MeshLambertMaterial({
            color: 0xe9a331,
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

        player.add(facing)
    },
    undefined,
    (error) =>{
        console.error("Gagal memuat model ayam :", error)
    }
)

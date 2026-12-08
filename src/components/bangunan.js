import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"

const loader = new GLTFLoader()

export function buatBangunan(url, targetHeight = 100) {
    const building = new THREE.Group()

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

            model.traverse((object) => {
                if (object.isMesh) {
                    object.castShadow = true
                    object.receiveShadow = true
                }
            })

            building.add(model)
        },
        undefined,
        (error) => console.error(`Gagal memuat bangunan ${url}:`, error)
    )
    
    return building
}
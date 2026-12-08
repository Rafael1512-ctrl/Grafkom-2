import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/Addons.js';
import { tileSize } from "../constants.js";

const loader = new GLTFLoader()
let oakTreePromise

function loadOakTree() {
    if (!oakTreePromise) {
        oakTreePromise = loader.loadAsync("/oak-tree-light.glb")
            .then((gltf) => gltf.scene)
            .catch((error) => {
                oakTreePromise = undefined
                throw error
            })
    }

    return oakTreePromise
}

export function Pohon(tileIndex, height) {
    const tree = new THREE.Group()
    tree.position.x = tileIndex * tileSize

    loadOakTree()
        .then((template) => {
            const model = template.clone(true)

            model.rotation.x = Math.PI / 2
            model.updateMatrixWorld(true)

            const bounds = new THREE.Box3().setFromObject(model)
            const size = bounds.getSize(new THREE.Vector3())

            if (size.z <= 0) {
                throw new Error("Model oak tidak memiliki tinggi yang valid.")
            }

            const targetHeight = 20 + height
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
                    object.castShadow = true;
                    object.receiveShadow = true;
                }
            });

            tree.add(model)
        })
        .catch((error) => {
            console.error("Gagal memuat model oak:", error)
        })

    return tree
}
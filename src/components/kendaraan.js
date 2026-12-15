import * as THREE from "three";
import { GLTFLoader} from "three/examples/jsm/Addons.js";
import { loadingManager } from "../assetLoader.js";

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
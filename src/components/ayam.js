import * as THREE from "three";
import { GLTFLoader} from "three/examples/jsm/Addons.js";

export const player = new THREE.Group()
const loader = new GLTFLoader()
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
        player.add(facing)
    },
    undefined,
    (error) =>{
        console.error("Gagal memuat model ayam :", error)
    }
)

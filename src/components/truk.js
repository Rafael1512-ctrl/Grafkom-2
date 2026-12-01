import * as THREE from "three";
import { pasangModelKendaraan } from "./kendaraan";

export function buattruk() {
    const truck = new THREE.Group();
    pasangModelKendaraan(
        truck, "/vehicles/1990s-pickup-truck.glb",72
    )
    return truck;
}

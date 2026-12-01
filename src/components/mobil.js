import * as THREE from "three";
import { pasangModelKendaraan } from "./kendaraan";

const modelMobil = [
    "1990s-taxi.glb",
    "1990s-suv.glb",
    "1990s-sports-car.glb",
    "1990s-sedan.glb",
    "1990s-police-car.glb",
    "1990s-off-roader.glb",
    "1990s-compact-car.glb",
]
export function buatMobil() {
    const car = new THREE.Group();
    const file = modelMobil[Math.floor(Math.random()*modelMobil.length)]
    pasangModelKendaraan(car,`/vehicles/${file}`,56)

    return car;
}

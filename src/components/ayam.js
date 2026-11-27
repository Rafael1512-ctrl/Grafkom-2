import * as THREE from "three";

export const player = ayam()

function ayam() {
    const badan = new THREE.Mesh(
        new THREE.BoxGeometry(15,15,20),
        new THREE.MeshLambertMaterial({
            color:"white",
            flatShading:true
        })
    )
    badan.position.z = 10
    return badan
}
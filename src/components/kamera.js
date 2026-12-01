import * as THREE from "three";

export function Kamera() {
    const size = 300;
    const viewRatio = window.innerWidth / window.innerHeight;
    const width = viewRatio < 1 ? size : size * viewRatio;
    const height = viewRatio < 1 ? size / viewRatio : size;

    const kamera = new THREE.OrthographicCamera(
        width / -2,
        width / 2,
        height / 2,
        height / -2,
        100,
        900
    );

    kamera.up.set(0, 0, 1);
    kamera.position.set(300,-300,300);
    kamera.lookAt(0,0,0);

    return kamera
}
import * as THREE from 'three';
import { tileSize } from "../constants.js";

export function Pohon(tileIndex, height) {
    const tree = new THREE.Group();
    tree.position.x = (tileIndex * tileSize);

    const trunk = new THREE.Mesh(
        new THREE.BoxGeometry(15, 15, 20),
        new THREE.MeshLambertMaterial({ color: 0x4d2926, flatShading: true,})
    );
    trunk.position.z = 10;
    tree.add(trunk);

    const crown = new THREE.Mesh(
        new THREE.BoxGeometry(30, 30, height),
        new THREE.MeshLambertMaterial({ color: 0x2e7d32, flatShading: true,})
    );
    crown.position.y = 12 + height / 2;
    tree.add(crown);

    return tree;
}
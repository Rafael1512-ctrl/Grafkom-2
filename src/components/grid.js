import * as THREE from "three";
import { tilesPerRow, tileSize } from "../constants.js";

export function buatGridBaris(color) {
    const roadWidth = tilesPerRow * tileSize;
    const positions = [];

    // Batas vertikal antarpetak
    for (let index = 0; index <= tilesPerRow; index += 1) {
        const x = -roadWidth / 2 + index * tileSize;
        positions.push(x, -tileSize / 2, 0, x, tileSize / 2, 0);
    }

    // Batas atas dan bawah baris
    positions.push(
        -roadWidth / 2, -tileSize / 2, 0, roadWidth / 2, -tileSize / 2, 0,
        -roadWidth / 2, tileSize / 2, 0, roadWidth / 2, tileSize / 2, 0
    );

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3)
    );

    const material = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
    });

    const grid = new THREE.LineSegments(geometry, material);
    grid.position.z = 0.08;
    return grid;
}
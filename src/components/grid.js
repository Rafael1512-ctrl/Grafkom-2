import * as THREE from "three";
import { tilesPerRow, tileSize } from "../constants.js";

// Cache geometri & material yang dibuat SEKALI dan dipakai ulang
// oleh semua baris. Baris tak pernah dihapus dari scene selama game
// berjalan (map hanya bertambah), sehingga berbagi instansi aman.
const shared = {};

function getShared() {
    if (shared.geometries) {
        return shared;
    }

    const roadWidth = tilesPerRow * tileSize;

    shared.geometries = {
        gridLines: createGridLineGeometry(roadWidth),
    };

    shared.materials = {
        gridWhite: new THREE.LineBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
        }),
        gridDark: new THREE.LineBasicMaterial({
            color: 0x315529,
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
        }),
    };

    return shared;
}

function createGridLineGeometry(roadWidth) {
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
    return geometry;
}

export function getGridBaris(color) {
    const { geometries, materials } = getShared();
    const material = color === 0x315529 ? materials.gridDark : materials.gridWhite;
    return new THREE.LineSegments(geometries.gridLines, material);
}

// Akses geometri & material grid bersama untuk pipeline merged geometry
// (dipakai map.js saat menggabungkan baris menjadi sedikit mesh).
export function getGridShared() {
    const { geometries, materials } = getShared();
    return {
        geometry: geometries.gridLines,
        materialWhite: materials.gridWhite,
        materialDark: materials.gridDark,
    };
}
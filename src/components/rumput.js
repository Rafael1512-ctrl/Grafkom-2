import * as THREE from "three";
import { tilesPerRow, tileSize } from "../constants.js";
import { getGridBaris } from "./grid.js";

// Geometri & material rumput dibuat SEKALI dan dipakai ulang semua baris.
const grassGeometryCache = {};
const grassMaterial = new THREE.MeshLambertMaterial({ color: 0xbaf455 });

function getGrassFoundationGeometry() {
    if (!grassGeometryCache.foundation) {
        grassGeometryCache.foundation = new THREE.BoxGeometry(
            tilesPerRow * tileSize,
            tileSize,
            3
        );
    }
    return grassGeometryCache.foundation;
}

export function Rumput(rowIndex) {
    const grass = new THREE.Group();
    grass.position.y = rowIndex * tileSize;

    const foundation = new THREE.Mesh(
        getGrassFoundationGeometry(),
        grassMaterial
    )
    foundation.position.z = -1.5;
    foundation.receiveShadow = true;
    grass.add(foundation);
    grass.add(getGridBaris(0x315529));

    return grass;
}

// Geometri baris rumput dalam koordinat dunia untuk digabungkan di map.js.
// Foundation digeser z = -1.5 sesuai mesh asli.
export function createGrassWorldGeometries(rowIndex) {
    const rowY = rowIndex * tileSize;
    const geometries = [];

    const foundation = getGrassFoundationGeometry().clone();
    foundation.translate(0, rowY, -1.5);
    geometries.push(foundation);

    return geometries;
}
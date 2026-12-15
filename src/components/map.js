import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createRoadWorldGeometries } from "./jalan.js";
import { createGrassWorldGeometries } from "./rumput.js";
import { getGridShared } from "./grid.js";
import { getTexture } from "../assetLoader.js";
import { tilesPerRow, tileSize } from "../constants.js";

export const metadata = [
    { type: "road", minTiles: 2, maxTiles: 4 },
    { type: "grass", minTiles: 1, maxTiles: 3 },
];

export const map = new THREE.Group();

// Mesh gabungan (satu per material) untuk mengurangi draw calls.
// Masing-masing mesh menampung geometri semua baris yang pernah dibuat.
let mergedRoadFoundation = null;
let mergedRoadDashes = null;
let mergedGrass = null;
let mergedGridWhite = null;
let mergedGridDark = null;

// Buffer geometri menunggu digabungkan, dikelompokkan per material.
let pendingRoadFoundations = [];
let pendingRoadDashes = [];
let pendingGrass = [];
let pendingGridWhite = [];
let pendingGridDark = [];

// Material gabungan (satu instansi per kelompok).
const roadTexture = getTexture("/textures/road.jpg");
roadTexture.repeat.set(tilesPerRow, 1);
const mergedRoadMaterial = new THREE.MeshLambertMaterial({ map: roadTexture });
const mergedGrassMaterial = new THREE.MeshLambertMaterial({ color: 0xbaf455 });
const mergedDashMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
const gridShared = getGridShared();
const mergedGridWhiteMaterial = gridShared.materialWhite;
const mergedGridDarkMaterial = gridShared.materialDark;

let nextRowIndex = 1;
let segmentIndex = 0;

function randomInteger(minimum, maximum) {
    return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

export function initializeMap(startRowIndex = 1) {
    map.clear();
    nextRowIndex = startRowIndex;
    segmentIndex = 0;
}

// Tambah baris dengan mengumpulkan geometri dunia (posisi baris ditanam
// ke vertex), lalu merge per material menjadi sedikit mesh.
export function tambahBaris() {
    const segment = metadata[segmentIndex % metadata.length];
    const tileCount = randomInteger(segment.minTiles, segment.maxTiles);

    for (let index = 0; index < tileCount; index += 1) {
        const rowIndex = nextRowIndex;

        if (segment.type === "road") {
            const [foundation, ...dashes] = createRoadWorldGeometries(rowIndex);
            pendingRoadFoundations.push(foundation);
            pendingRoadDashes.push(...dashes);
            pendingGridWhite.push(
                gridShared.geometry.clone().translate(0, rowIndex * tileSize, 0.08)
            );
        } else {
            pendingGrass.push(...createGrassWorldGeometries(rowIndex));
            pendingGridDark.push(
                gridShared.geometry.clone().translate(0, rowIndex * tileSize, 0.08)
            );
        }

        nextRowIndex += 1;
    }

    segmentIndex += 1;
    rebuildMergedMeshes();
}

// Gabungkan geometri yang tertunda ke mesh bersama.
// Pola "append": geometri lama tidak dibuang, hanya mesh baru dibuat
// dari seluruh buffer (merge + replace). Dipanggil per baris agar
// pertumbuhan peta tetap ter-handle tanpa lag yang menumpuk.
function rebuildMergedMeshes() {
    if (pendingRoadFoundations.length > 0) {
        mergedRoadFoundation = rebuildMesh(
            mergedRoadFoundation,
            pendingRoadFoundations,
            mergedRoadMaterial
        );
        pendingRoadFoundations = [];
    }

    if (pendingRoadDashes.length > 0) {
        mergedRoadDashes = rebuildMesh(
            mergedRoadDashes,
            pendingRoadDashes,
            mergedDashMaterial
        );
        pendingRoadDashes = [];
    }

    if (pendingGrass.length > 0) {
        mergedGrass = rebuildMesh(mergedGrass, pendingGrass, mergedGrassMaterial);
        pendingGrass = [];
    }

    if (pendingGridWhite.length > 0) {
        mergedGridWhite = rebuildMesh(
            mergedGridWhite,
            pendingGridWhite,
            mergedGridWhiteMaterial,
            true
        );
        pendingGridWhite = [];
    }

    if (pendingGridDark.length > 0) {
        mergedGridDark = rebuildMesh(
            mergedGridDark,
            pendingGridDark,
            mergedGridDarkMaterial,
            true
        );
        pendingGridDark = [];
    }
}

function rebuildMesh(existingMesh, geometries, material, isLines = false) {
    // Gabungkan geometri lama (yang sudah ada di mesh sebelumnya) dengan
    // yang baru agar mesh tunggal mencakup seluruh peta.
    let allGeometries = geometries;
    if (existingMesh) {
        allGeometries = [existingMesh.geometry, ...geometries];
    }

    const merged = mergeGeometries(allGeometries);

    if (!merged) {
        console.warn("mergeGeometries gagal untuk mesh peta");
        return existingMesh;
    }

    if (existingMesh) {
        existingMesh.geometry.dispose();
        map.remove(existingMesh);
    }

    const mesh = isLines
        ? new THREE.LineSegments(merged, material)
        : new THREE.Mesh(merged, material);

    map.add(mesh);
    return mesh;
}

export function renderMapUntil(targetRowIndex) {
    const tileRows = { roadRows: [], grassRows: [] };

    while (nextRowIndex <= targetRowIndex) {
        const segmentType = metadata[segmentIndex % metadata.length].type;
        const firstRowIndex = nextRowIndex;
        tambahBaris();

        const rowIndices = segmentType === "road"
            ? tileRows.roadRows
            : tileRows.grassRows;
        for (let rowIndex = firstRowIndex; rowIndex < nextRowIndex; rowIndex += 1) {
            rowIndices.push(rowIndex);
        }
    }

    return tileRows;
}

import * as THREE from "three"
import { tilesPerRow,tileSize } from "../constants"
import { getTexture, getAsphaltTexture } from "../assetLoader.js";

// Tekstur aspal procedural (512px canvas) — variasi warna halus tanpa grid.
const asphaltTexture = getAsphaltTexture();
// Repeat: sepanjang jalan aspal mengulang per 2 tile agar grain terlihat
// dalam skala nyata; melintang 1× per lebar baris.
asphaltTexture.repeat.set(tilesPerRow / 2, 1);

// Material jalan dibuat SEKALI dan dipakai ulang untuk semua baris jalan.
const roadMaterial = new THREE.MeshLambertMaterial({ map: asphaltTexture });

export function jalan(rowIndex){
    const road = new THREE.Group()
    road.position.y = rowIndex*tileSize

    // Geometri foundation dibuat SEKALI (cache) dan dipakai ulang tiap baris.
    const roadFoundationGeometry = getRoadFoundationGeometry();
    const foundation = new THREE.Mesh(roadFoundationGeometry, roadMaterial)
    foundation.receiveShadow = true;
    road.add(foundation)
    // bikin garis
    const roadLength = tilesPerRow * tileSize;
    const dashLength = tileSize * 0.45;
    const dashGap = tileSize * 0.35;
    const dashWidth = 1.5;

    const dashCount = Math.floor(
        roadLength / (dashLength + dashGap)
    );

    // Geometri & material dash juga dipakai ulang antar baris jalan.
    const dashGeometry = getDashGeometry(dashLength, dashWidth);
    const dashMaterial = getDashMaterial();
    const markings = new THREE.InstancedMesh(
        dashGeometry,
        dashMaterial,
        dashCount
    );
    const matrix = new THREE.Matrix4();

    for (let index = 0; index < dashCount; index += 1) {
        const x = -roadLength / 2
            + dashLength / 2
            + index * (dashLength + dashGap);

        matrix.makeTranslation(x, 0, 0.05);
        markings.setMatrixAt(index, matrix);
    }

    road.add(markings)

    return road
}

// --- Cache geometri/material jalan (dibuat sekali, dipakai semua baris) ---
const roadGeometryCache = {};
const roadMaterialCache = {};

function getRoadFoundationGeometry() {
    if (!roadGeometryCache.foundation) {
        roadGeometryCache.foundation = new THREE.PlaneGeometry(
            tilesPerRow * tileSize,
            tileSize
        );
    }
    return roadGeometryCache.foundation;
}

function getDashGeometry(dashLength, dashWidth) {
    if (!roadGeometryCache.dash) {
        roadGeometryCache.dash = new THREE.PlaneGeometry(dashLength, dashWidth);
    }
    return roadGeometryCache.dash;
}

function getDashMaterial() {
    if (!roadMaterialCache.dash) {
        roadMaterialCache.dash = new THREE.MeshBasicMaterial({
            color: 0xffffff,
        });
    }
    return roadMaterialCache.dash;
}

// Geometri baris jalan dalam koordinat dunia (posisi baris ditanam ke
// vertex) untuk digabungkan menjadi sedikit mesh di map.js.
// Mengembalikan array geometri, satu per material: [foundation, dashes].
// Pemanggil WAJIB meng-clone sebelum transformasi (geometri cache bersama).
export function createRoadWorldGeometries(rowIndex) {
    const roadWidth = tilesPerRow * tileSize;
    const rowY = rowIndex * tileSize;
    const geometries = [];

    // Foundation jalan
    const foundation = getRoadFoundationGeometry().clone();
    foundation.translate(0, rowY, 0);
    geometries.push(foundation);

    // Dash markings sebagai geometri biasa (bukan InstancedMesh)
    const dashLength = tileSize * 0.45;
    const dashGap = tileSize * 0.35;
    const roadLength = roadWidth;
    const dashCount = Math.floor(roadLength / (dashLength + dashGap));

    const dashTemplate = getDashGeometry(dashLength, 1.5);
    const dashPositions = [];

    for (let index = 0; index < dashCount; index += 1) {
        const x = -roadLength / 2 + dashLength / 2 + index * (dashLength + dashGap);
        const dash = dashTemplate.clone();
        dash.translate(x, rowY, 0.05);
        dashPositions.push(dash);
    }

    geometries.push(...dashPositions);
    return geometries;
}
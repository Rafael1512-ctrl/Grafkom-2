import * as THREE from "three"
import { tilesPerRow,tileSize } from "../constants"
import { buatGridBaris } from "./grid.js";

const roadTexture = new THREE.TextureLoader().load("/textures/road.jpg");
roadTexture.colorSpace = THREE.SRGBColorSpace;
roadTexture.wrapS = THREE.RepeatWrapping;
roadTexture.wrapT = THREE.RepeatWrapping;
roadTexture.repeat.set(tilesPerRow, 1);

export function jalan(rowIndex){
    const road = new THREE.Group()
    road.position.y = rowIndex*tileSize

    const foundation = new THREE.Mesh(
        new THREE.PlaneGeometry(tilesPerRow*tileSize,tileSize),
        new THREE.MeshLambertMaterial({ map: roadTexture })
    )
    foundation.receiveShadow = true;
    road.add(foundation)
    // bikin garis
    const roadLength = tilesPerRow * tileSize;
    const dashLength = tileSize * 0.45;
    const dashGap = tileSize * 0.35;
    const dashWidth = 1.5;

    const dashGeometry = new THREE.PlaneGeometry(dashLength, dashWidth);
    const dashMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const dashCount = Math.floor(
        roadLength / (dashLength + dashGap)
    );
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
    road.add(buatGridBaris(0xffffff));

    return road
}
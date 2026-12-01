import * as THREE from "three";
import { jalan } from "./jalan.js";
import { Rumput } from "./rumput.js";

export const metadata = [
    { type: "road", minTiles: 2, maxTiles: 4 },
    { type: "grass", minTiles: 1, maxTiles: 3 },
];

export const map = new THREE.Group();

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

export function tambahBaris() {
    const segment = metadata[segmentIndex % metadata.length];
    const tileCount = randomInteger(segment.minTiles, segment.maxTiles);

    for (let index = 0; index < tileCount; index += 1) {
        const rowIndex = nextRowIndex;
        const tile = segment.type === "road"
            ? jalan(rowIndex)
            : Rumput(rowIndex);
        map.add(tile);
        nextRowIndex += 1;
    }

    segmentIndex += 1;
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

import * as THREE from "three"
import { player, updateWalkAnimation } from "./components/ayam.js";
import { buatMobil } from "./components/mobil.js";
import { buattruk } from "./components/truk.js";
import { buatBangunan } from "./components/bangunan.js";
import { Pohon } from "./components/pohon.js";
import { Rumput } from "./components/rumput.js";
import { initializeMap, map, renderMapUntil } from "./components/map.js";
import { Kamera } from "./components/kamera.js";
import { maxTileIndex, minTileIndex, tileSize } from "./constants.js";


const scene = new THREE.Scene()
scene.background = new THREE.Color(0xbaf455);

const camera = Kamera()
scene.add(camera)
const cameraFollowOffsetY = camera.position.y
const cameraFollowOffsetX = camera.position.x

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

scene.add(new THREE.AmbientLight(0xffffff, 0.6));

const light = new THREE.DirectionalLight(0xffffff, 1.5);
light.position.set(100, -100, 200);
light.castShadow = true;
light.shadow.mapSize.set(2048, 2048);
scene.add(light);

scene.add(player);
const playerStartRow = 0;
const roadRowIndex = playerStartRow + 1;
scene.add(Rumput(-2));
scene.add(Rumput(-1));
scene.add(Rumput(playerStartRow));
initializeMap(roadRowIndex);
scene.add(map);
const rowsAhead = 20;
const initialTileRows = renderMapUntil(playerStartRow + rowsAhead);


const playerStartTileIndex = 0;
player.position.set(
    playerStartTileIndex * tileSize ,
    playerStartRow * tileSize ,
    0
);

const roadMinX = (minTileIndex - 0.5) * tileSize - 18;
const roadMaxX = (maxTileIndex + 0.5) * tileSize + 18;
const playerMinX = -22 * tileSize;
const playerMaxX = 30 * tileSize;
const carLoopWidth = roadMaxX - roadMinX;
const carSpeed = 200;
const moveDuration = 0.24;
let previousFrameTime = 0;
let playerMove = null;
const vehicles = [];
const playerBounds = new THREE.Box3();
const vehicleBounds = new THREE.Box3();
const treeTiles = new Set();
let gameStarted = false;

function getTileKey(tileIndex, rowIndex) {
    return `${tileIndex}:${rowIndex}`;
}

function randomInteger(minimum, maximum) {
    return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

const vehiclesPerRow = 2
function spawn_vehicles(rowIndices) {
    for (const rowIndex of rowIndices) {
        const spacing = carLoopWidth/vehiclesPerRow
        for (let index = 0; index < vehiclesPerRow; index +=1){
            const isTruck = Math.random() < 0.3;
            const vehicle = isTruck ? buattruk() : buatMobil();
            const margin = 36
            const vehicleX = roadMinX + index * spacing + margin + Math.random()*(spacing -2 *margin)

            vehicle.position.set(vehicleX, rowIndex * tileSize, 0);
            vehicle.rotation.x = Math.PI / 2;
            scene.add(vehicle);
            vehicles.push(vehicle);
        }
        
    }
}

function spawn_pohon(grassRows) {
    for (const rowIndex of grassRows) {
        const availableTileIndices = [];
        for (let tileIndex = minTileIndex; tileIndex <= maxTileIndex; tileIndex += 1) {
            availableTileIndices.push(tileIndex);
        }

        const treeCount = randomInteger(10, 15);
        for (let index = 0; index < treeCount; index += 1) {
            const randomIndex = randomInteger(0, availableTileIndices.length - 1);
            const tileIndex = availableTileIndices.splice(randomIndex, 1)[0];
            treeTiles.add(getTileKey(tileIndex, rowIndex));
            const tree = Pohon(tileIndex, randomInteger(20, 30));
            tree.position.y = rowIndex * tileSize;
            scene.add(tree);
        }
    }
}

spawn_vehicles(initialTileRows.roadRows);
spawn_pohon([-2, -1, ...initialTileRows.grassRows]);

for (let rowIndex = -12; rowIndex <= playerStartRow; rowIndex += 1) {
    scene.add(Rumput(rowIndex));
}

const cameraMinTargetX = -15 * tileSize;
const cameraMaxTargetX = 22 * tileSize;

function updateCameraPosition() {
    const targetX = THREE.MathUtils.clamp(
        player.position.x,
        cameraMinTargetX,
        cameraMaxTargetX
    );

    camera.position.x = targetX + cameraFollowOffsetX;
    camera.position.y = player.position.y + cameraFollowOffsetY;
    camera.lookAt(targetX, player.position.y, 0);
}

function checkVehicleCollision() {
    playerBounds.setFromObject(player);

    for (const vehicle of vehicles) {
        vehicleBounds.setFromObject(vehicle);
        if (!vehicleBounds.isEmpty() && playerBounds.intersectsBox(vehicleBounds)) {
            gameStarted = false;
            playerMove = null;
            gameOverMenu.hidden = false;
            return;
        }
    }
}

function startPlayerMove(targetX, targetY) {
    if (playerMove || (targetX === player.position.x && targetY === player.position.y)) {
        return false;
    }

    if (targetY > player.position.y) {
        const newTileRows = renderMapUntil(targetY / tileSize + rowsAhead);
        spawn_vehicles(newTileRows.roadRows);
        spawn_pohon(newTileRows.grassRows);
    }

    if (targetX > player.position.x) {
        player.rotation.z = -Math.PI / 2;
    } else if (targetX < player.position.x) {
        player.rotation.z = Math.PI / 2;
    } else if (targetY < player.position.y) {
        player.rotation.z = Math.PI;
    } else {
        player.rotation.z = 0;
    }

    playerMove = {
        startX: player.position.x,
        startY: player.position.y,
        targetX,
        targetY,
        elapsed: 0,
    };
    return true;
}

function process_keyboard(event) {
    if (!gameStarted || event.repeat || playerMove) {
        return;
    }

    let targetX = player.position.x;
    let targetY = player.position.y;
    const key = event.key.toLowerCase();
    if (key === "a" || key === "arrowleft") {
        targetX = Math.max(playerMinX, targetX - tileSize);
    } else if (key === "d" || key === "arrowright") {
        targetX = Math.min(playerMaxX, targetX + tileSize);
    } else if (key === "w" || key === "arrowup") {
        targetY += tileSize;
    } else if (key === "s" || key === "arrowdown") {
        targetY = Math.max(-2 * tileSize, targetY - tileSize);
    } else {
        return;
    }
    // collision ayam dan pohon
    const targetTileIndex = Math.round(targetX / tileSize);
    const targetRowIndex = Math.round(targetY / tileSize);
    if (treeTiles.has(getTileKey(targetTileIndex, targetRowIndex))) {
        event.preventDefault();
        return;
    }

    if (!startPlayerMove(targetX, targetY)) {
        return;
    }

    event.preventDefault();
}

window.addEventListener("keydown", process_keyboard);

const gameMenu = document.querySelector("#game-menu");
const gameOverMenu = document.querySelector("#game-over-menu");
const playButton = document.querySelector("#play-button");
const restartButton = document.querySelector("#restart-button");

playButton.addEventListener("click", () => {
    gameStarted = true;
    gameMenu.hidden = true;
});

restartButton.addEventListener("click", () => {
    window.location.reload();
});

//USER
window.addEventListener("resize",function(){
    var width = window.innerWidth
    var height = window.innerHeight
    renderer.setSize(width,height)
    camera.aspect = width/height
    camera.updateProjectionMatrix()
})

//USER
function animate(frameTime){
    requestAnimationFrame(animate)
    const delta = previousFrameTime === 0
        ? 0
        : Math.min((frameTime - previousFrameTime) / 1000, 0.05)
    previousFrameTime = frameTime

    if (gameStarted && playerMove) {
        playerMove.elapsed = Math.min(playerMove.elapsed + delta, moveDuration);
        const progress = playerMove.elapsed / moveDuration;
        const easedProgress = progress * progress * (3 - 2 * progress);
        player.position.x = playerMove.startX
            + (playerMove.targetX - playerMove.startX) * easedProgress;
        player.position.y = playerMove.startY
            + (playerMove.targetY - playerMove.startY) * easedProgress;
        player.position.z = Math.sin(Math.PI * progress) * 0.65;
        updateWalkAnimation(progress);
        updateCameraPosition();

        if (progress === 1) {
            player.position.set(playerMove.targetX, playerMove.targetY, 0);
            playerMove = null;
        }
    }

    if (gameStarted) {
        for (const vehicle of vehicles) {
            vehicle.position.x += carSpeed * delta
            if (vehicle.position.x > roadMaxX) {
                vehicle.position.x = roadMinX
            }
        }

        checkVehicleCollision();
    }

    // pohon.rotation.y +=0.01
    renderer.render(scene,camera)
}

requestAnimationFrame(animate)

// model.traverse((object) => {
//     if (object.isMesh) {
//         object.castShadow = true;
//         object.receiveShadow = true;
//     }
// });

const backgroundGround = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshLambertMaterial({ color: 0xbaf455 })
);

backgroundGround.position.z = -3.1;
backgroundGround.receiveShadow = true;
scene.add(backgroundGround);

const buildingRow = playerStartRow - 5;

const backgroundGrassRows = Array.from(
    { length: 10 },
    (_, index) => index - 12
).filter((rowIndex) => rowIndex !== buildingRow);


const buildingFiles = [
    "/building/duplex-house-light.glb",
    "/building/general-store.glb",
    "/building/city-block-filler-light.glb",
    "/building/duplex-house-light.glb",
    "/building/general-store.glb",
    "/building/city-block-filler-light.glb",
    "/building/duplex-house-light.glb",
    "/building/general-store.glb",
    "/building/city-block-filler-light.glb",
];

const buildingTiles = [-32, -24, -16, -8, 0, 8, 16, 24, 32];

buildingFiles.forEach((url, index) => {
    const building = buatBangunan(url, 80);
    building.position.set(
        buildingTiles[index] * tileSize,
        buildingRow * tileSize,
        0
    );
    scene.add(building);
});
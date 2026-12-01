import * as THREE from "three"
import { player } from "./components/ayam.js";
import { buatMobil } from "./components/mobil.js";
import { Pohon } from "./components/pohon.js";
import { Rumput } from "./components/rumput.js";
import { initializeMap, map, renderMapUntil } from "./components/map.js";
import { Kamera } from "./components/kamera.js";
import { maxTileIndex, minTileIndex, tileSize } from "./constants.js";


const scene = new THREE.Scene()
scene.background = new THREE.Color(0xf5f5f0)

const camera = Kamera()
scene.add(camera)
const cameraFollowOffsetY = camera.position.y

const renderer = new THREE.WebGLRenderer()
renderer.setSize(window.innerWidth,window.innerHeight)
document.body.appendChild(renderer.domElement)

scene.add(new THREE.AmbientLight(0xffffff, 0.6));

const light = new THREE.DirectionalLight(0xffffff, 0.8);
light.position.set(10, 20, 15);
scene.add(light);

scene.add(player);
const playerStartRow = 0;
const roadRowIndex = playerStartRow + 1;
scene.add(Rumput(-2));
scene.add(Rumput(-1));
scene.add(Rumput(playerStartRow));
initializeMap(roadRowIndex);
scene.add(map);
const rowsAhead = 10;
const initialTileRows = renderMapUntil(playerStartRow + rowsAhead);

player.position.x = -15
player.position.y = playerStartRow * tileSize

const roadMinX = (minTileIndex - 0.5) * tileSize - 18;
const roadMaxX = (maxTileIndex + 0.5) * tileSize + 18;
const carLoopWidth = roadMaxX - roadMinX;
const carSpeed = 400;
let previousFrameTime = 0;
const cars = [];

function randomInteger(minimum, maximum) {
    return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

function spawn_mobil(rowIndices) {
    for (const rowIndex of rowIndices) {
        const car = buatMobil();
        const carX = roadMinX + 36 + Math.random() * (carLoopWidth - 72);
        car.position.set(carX, rowIndex * tileSize, 0);
        car.scale.set(4.5, 4.5, 4.5);
        car.rotation.x = Math.PI / 2;
        scene.add(car);
        cars.push(car);
    }
}

function spawn_pohon(grassRows) {
    for (const rowIndex of grassRows) {
        const availableTileIndices = [];
        for (let tileIndex = minTileIndex; tileIndex <= maxTileIndex; tileIndex += 1) {
            availableTileIndices.push(tileIndex);
        }

        const treeCount = randomInteger(3, 5);
        for (let index = 0; index < treeCount; index += 1) {
            const randomIndex = randomInteger(0, availableTileIndices.length - 1);
            const tileIndex = availableTileIndices.splice(randomIndex, 1)[0];
            const tree = Pohon(tileIndex, randomInteger(25, 45));
            tree.position.y = rowIndex * tileSize;
            scene.add(tree);
        }
    }
}

spawn_mobil(initialTileRows.roadRows);
spawn_pohon([-2, -1, ...initialTileRows.grassRows]);

function movePlayerForward() {
    player.position.y += tileSize;
    const newTileRows = renderMapUntil(player.position.y / tileSize + rowsAhead);
    spawn_mobil(newTileRows.roadRows);
    spawn_pohon(newTileRows.grassRows);
    camera.position.y = player.position.y + cameraFollowOffsetY;
    camera.lookAt(0, player.position.y, 0);
}

window.addEventListener("keydown", function(event) {
    if (event.repeat || (event.key !== "ArrowUp" && event.key.toLowerCase() !== "w")) {
        return;
    }

    event.preventDefault();
    movePlayerForward();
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

    for (const car of cars) {
        car.position.x += carSpeed * delta
        if (car.position.x > roadMaxX) {
            car.position.x = roadMinX
        }
    }

    // pohon.rotation.y +=0.01
    renderer.render(scene,camera)
}

requestAnimationFrame(animate)
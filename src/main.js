import * as THREE from "three"
import { player, updateWalkAnimation } from "./components/ayam.js";
import { buatBangunan } from "./components/bangunan.js";
import { initTreeField, addTree } from "./components/pohon.js";
import { Rumput } from "./components/rumput.js";
import { initializeMap, map, renderMapUntil } from "./components/map.js";
import { Kamera } from "./components/kamera.js";
import { preloadTextures, loadingManager } from "./assetLoader.js";
import { acquireVehicle, releaseVehicle, prewarm } from "./vehiclePool.js";
import { clearSpatialGrid, insertIntoGrid, queryGrid } from "./spatialGrid.js";
import { maxTileIndex, minTileIndex, tileSize, SHADOW_MAP_SIZE, SHADOW_CAMERA_EXTENT } from "./constants.js";


const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9bd5f3);

const skyTime = { value: 0 };
const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(850, 48, 32),
    new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
            uTime: skyTime,
        },
        vertexShader: `
            varying vec3 vSkyDirection;

            void main() {
                vSkyDirection = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            varying vec3 vSkyDirection;

            float hash(vec2 point) {
                return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
            }

            float noise(vec2 point) {
                vec2 cell = floor(point);
                vec2 blend = fract(point);
                blend = blend * blend * (3.0 - 2.0 * blend);
                return mix(
                    mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x),
                    mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), blend.x),
                    blend.y
                );
            }

            void main() {
                vec3 direction = normalize(vSkyDirection);
                float height = max(direction.z, 0.0);
                vec3 horizon = vec3(0.79, 0.91, 0.97);
                vec3 zenith = vec3(0.19, 0.55, 0.84);
                vec3 skyColor = mix(horizon, zenith, pow(height, 0.72));

                vec2 cloudPoint = direction.xy / max(direction.z + 0.48, 0.18);
                cloudPoint = cloudPoint * 3.2 + vec2(uTime * 0.012, uTime * 0.004);
                float cloudShape = noise(cloudPoint) * 0.65
                    + noise(cloudPoint * 2.1 + 8.3) * 0.35;
                float cloudAmount = smoothstep(0.57, 0.76, cloudShape)
                    * smoothstep(-0.15, 0.18, direction.z);
                skyColor = mix(skyColor, vec3(0.98, 0.99, 1.0), cloudAmount * 0.72);

                vec3 sunDirection = normalize(vec3(-0.48, 0.62, 0.62));
                float sunGlow = pow(max(dot(direction, sunDirection), 0.0), 24.0);
                skyColor += vec3(1.0, 0.78, 0.48) * sunGlow * 0.2;

                gl_FragColor = vec4(skyColor, 1.0);
            }
        `,
    })
);
// Aman untuk culling: dome mengikuti posisi kamera setiap frame (lihat animate()),
// sehingga bounding sphere (radius 850) selalu berpusat di kamera dan tidak
// akan pernah keluar dari frustum secara keliru.
skyDome.frustumCulled = true;
scene.add(skyDome);

const camera = Kamera()
scene.add(camera)
const cameraFollowOffset = new THREE.Vector2(camera.position.x, camera.position.y)
const cameraFollowOffsetZ = camera.position.z
const povCamera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.1,
    1500
);
let isPovCamera = false;
let cameraYaw = 0;
let targetCameraYaw = 0;
let cameraDragPointerId = null;
let previousCameraPointerX = 0;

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
light.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
// Perluas frustum shadow camera agar menutupi seluruh area bermain
// (sebelumnya memakai default Three.js ±5 unit, terlalu sempit).
const extent = SHADOW_CAMERA_EXTENT;
light.shadow.camera.left = -extent;
light.shadow.camera.right = extent;
light.shadow.camera.top = extent;
light.shadow.camera.bottom = -extent;
light.shadow.camera.near = 50;
light.shadow.camera.far = 900;
light.shadow.camera.updateProjectionMatrix();
scene.add(light);

scene.add(player);
const playerStartRow = 0;
const roadRowIndex = playerStartRow + 1;
// Field pohon terinstansi: satu InstancedMesh per bagian model pohon.
scene.add(initTreeField());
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
let collisionAnimation = null;
const vehicles = [];
const lodObjects = [];
const playerBounds = new THREE.Box3();
const vehicleBounds = new THREE.Box3();
const treeTiles = new Set();
let gameStarted = false;
const collisionAnimationDuration = 1.1;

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
            const vehicle = acquireVehicle(isTruck);
            const margin = 36
            const vehicleX = roadMinX + index * spacing + margin + Math.random()*(spacing -2 *margin)

            vehicle.position.set(vehicleX, rowIndex * tileSize, 0);
            vehicle.rotation.x = Math.PI / 2;
            vehicle.userData.isTruck = isTruck;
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
            addTree({
                tileIndex,
                rowIndex,
                targetHeight: randomInteger(20, 30),
            });
        }
    }
}

spawn_vehicles(initialTileRows.roadRows);
spawn_pohon([-2, -1, ...initialTileRows.grassRows]);

// Isi pool kendaraan di awal agar spawn saat gameplay tidak membuat objek baru.
prewarm(12, scene);

for (let rowIndex = -12; rowIndex <= playerStartRow; rowIndex += 1) {
    scene.add(Rumput(rowIndex));
}

const cameraMinTargetX = -15 * tileSize;
const cameraMaxTargetX = 22 * tileSize;

function orbitCameraOffset(x, y, z, yaw) {
    const horizontalDistance = Math.hypot(x, y);
    const azimuth = Math.atan2(y, x) + yaw;
    return new THREE.Vector3(
        horizontalDistance * Math.cos(azimuth),
        horizontalDistance * Math.sin(azimuth),
        z
    );
}

function updateCameraPosition() {
    if (isPovCamera) {
        const target = new THREE.Vector3(
            player.position.x,
            player.position.y + 8,
            player.position.z + 4
        );
        const povOffset = orbitCameraOffset(36, -28, 20, cameraYaw);
        povCamera.position.set(
            target.x + povOffset.x,
            target.y + povOffset.y,
            target.z + povOffset.z
        );
        povCamera.up.set(0, 0, 1);
        povCamera.lookAt(target);
        return;
    }

    const targetX = THREE.MathUtils.clamp(
        player.position.x,
        cameraMinTargetX,
        cameraMaxTargetX
    );

    const followOffset = orbitCameraOffset(
        cameraFollowOffset.x,
        cameraFollowOffset.y,
        cameraFollowOffsetZ,
        cameraYaw
    );
    camera.position.x = targetX + followOffset.x;
    camera.position.y = player.position.y + followOffset.y;
    camera.position.z = followOffset.z;
    camera.lookAt(targetX, player.position.y, 0);
}

function createVehicleExplosion(position) {
    const group = new THREE.Group();
    group.position.copy(position);

    const flash = new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 8),
        new THREE.MeshBasicMaterial({
            color: 0xff4a12,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
        })
    );
    group.add(flash);

    const core = new THREE.Mesh(
        new THREE.SphereGeometry(1, 10, 8),
        new THREE.MeshBasicMaterial({
            color: 0xfff29a,
            transparent: true,
            opacity: 1,
            depthWrite: false,
        })
    );
    group.add(core);

    const flameColors = [0xff3415, 0xff6818, 0xffa51f, 0xffe14a];
    const flames = [];
    for (let index = 0; index < 24; index += 1) {
        const angle = (index / 24) * Math.PI * 2;
        const velocity = new THREE.Vector3(
            Math.cos(angle) * (10 + (index % 4) * 2),
            Math.sin(angle) * (10 + (index % 4) * 2),
            7 + (index % 5) * 2
        );
        const mesh = new THREE.Mesh(
            new THREE.ConeGeometry(1.3 + (index % 3) * 0.35, 6 + (index % 4) * 2, 6),
            new THREE.MeshBasicMaterial({
                color: flameColors[index % flameColors.length],
                transparent: true,
                opacity: 1,
                depthWrite: false,
            })
        );
        mesh.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            velocity.clone().normalize()
        );
        group.add(mesh);
        flames.push({
            mesh,
            velocity,
        });
    }

    const smoke = [];
    const smokeColors = [0x51483e, 0x716050];
    for (let index = 0; index < 10; index += 1) {
        const angle = (index / 10) * Math.PI * 2;
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(1, 8, 6),
            new THREE.MeshBasicMaterial({
                color: smokeColors[index % smokeColors.length],
                transparent: true,
                opacity: 0,
                depthWrite: false,
            })
        );
        group.add(mesh);
        smoke.push({
            mesh,
            velocity: new THREE.Vector3(
                Math.cos(angle) * (4 + (index % 3) * 2),
                Math.sin(angle) * (4 + (index % 3) * 2),
                8 + (index % 4) * 2
            ),
        });
    }

    scene.add(group);
    return { group, flash, core, flames, smoke };
}

function updateVehicleExplosion(explosion, progress) {
    explosion.flash.scale.setScalar(2 + progress * 15);
    explosion.flash.material.opacity = 1 - progress;
    explosion.core.scale.setScalar(1 + progress * 8);
    explosion.core.material.opacity = Math.max(0, 1 - progress * 2);

    for (const { mesh, velocity } of explosion.flames) {
        mesh.position.copy(velocity).multiplyScalar(progress);
        mesh.position.z -= 12 * progress * progress;
        mesh.scale.setScalar((1 - progress * 0.4) * (1 + Math.sin(progress * Math.PI * 4) * 0.2));
        mesh.material.opacity = 1 - progress;
    }

    const smokeProgress = Math.max(0, Math.min(1, (progress - 0.12) / 0.88));
    for (const { mesh, velocity } of explosion.smoke) {
        mesh.position.copy(velocity).multiplyScalar(smokeProgress);
        mesh.position.z += smokeProgress * 3;
        mesh.scale.setScalar(0.7 + smokeProgress * 2);
        mesh.material.opacity = Math.sin(smokeProgress * Math.PI) * 0.65;
    }
}

function createChickenHitEffect(position) {
    const group = new THREE.Group();
    group.position.copy(position);
    group.position.z = 0.2;

    const splat = new THREE.Mesh(
        new THREE.CircleGeometry(1, 12),
        new THREE.MeshBasicMaterial({
            color: 0xb51d2a,
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
        })
    );
    splat.scale.setScalar(0.15);
    group.add(splat);

    const droplets = [];
    for (let index = 0; index < 9; index += 1) {
        const angle = (index / 9) * Math.PI * 2;
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.7, 7, 5),
            new THREE.MeshBasicMaterial({
                color: index % 2 === 0 ? 0xc92230 : 0x8f1422,
                transparent: true,
                opacity: 0.95,
                depthWrite: false,
            })
        );
        mesh.scale.set(0.65, 0.85, 1.2);
        group.add(mesh);
        droplets.push({
            mesh,
            velocity: new THREE.Vector3(
                Math.cos(angle) * (5 + (index % 3) * 2),
                Math.sin(angle) * (5 + (index % 3) * 2),
                4 + (index % 4) * 2
            ),
        });
    }

    scene.add(group);
    return { group, splat, droplets };
}

function updateChickenHitEffect(effect, progress) {
    effect.splat.scale.setScalar(0.15 + progress * 4);
    effect.splat.material.opacity = 0.8 * (1 - progress);

    for (const { mesh, velocity } of effect.droplets) {
        mesh.position.copy(velocity).multiplyScalar(progress);
        mesh.position.z = Math.max(
            0.1,
            velocity.z * progress - 8 * progress * progress
        );
        mesh.scale.setScalar(1 - progress * 0.7);
        mesh.material.opacity = 1 - progress;
    }
}

function checkVehicleCollision() {
    playerBounds.setFromObject(player);

    // Spatial partitioning: hanya uji kendaraan di sel player + tetangga.
    const candidates = queryGrid(player.position.x, player.position.y);

    for (const vehicle of candidates) {
        vehicleBounds.setFromObject(vehicle);
        if (!vehicleBounds.isEmpty() && playerBounds.intersectsBox(vehicleBounds)) {
            const playerSize = playerBounds.getSize(new THREE.Vector3());
            gameStarted = false;
            playerMove = null;
            // Kembalikan kendaraan ke pool alih-alih hanya menyembunyikannya,
            // agar Group + model GLTF-nya bisa dipakai ulang spawn berikutnya.
            vehicles.splice(vehicles.indexOf(vehicle), 1);
            releaseVehicle(vehicle, vehicle.userData.isTruck);
            collisionAnimation = {
                elapsed: 0,
                startX: player.position.x,
                startY: player.position.y,
                startRotationY: player.rotation.y,
                startRotationZ: player.rotation.z,
                direction: Math.sign(carSpeed),
                tipHeight: Math.max(playerSize.x, playerSize.y) / 2,
                explosion: createVehicleExplosion(
                    vehicleBounds.getCenter(new THREE.Vector3())
                ),
                hitEffect: createChickenHitEffect(player.position),
            };
            updateWalkAnimation(0);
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
    if (!gameStarted || event.repeat) {
        return;
    }

    const key = event.key.toLowerCase();
    if (event.shiftKey && (key === "arrowleft" || key === "arrowright")) {
        targetCameraYaw += key === "arrowleft" ? 0.08 : -0.08;
        event.preventDefault();
        return;
    }

    if (playerMove) {
        return;
    }

    let targetX = player.position.x;
    let targetY = player.position.y;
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

renderer.domElement.addEventListener("pointerdown", (event) => {
    if (!gameStarted || event.button !== 0) {
        return;
    }

    cameraDragPointerId = event.pointerId;
    previousCameraPointerX = event.clientX;
    renderer.domElement.setPointerCapture(event.pointerId);
    renderer.domElement.style.cursor = "grabbing";
});

renderer.domElement.addEventListener("pointermove", (event) => {
    if (event.pointerId !== cameraDragPointerId) {
        return;
    }

    const deltaX = event.clientX - previousCameraPointerX;
    previousCameraPointerX = event.clientX;
    targetCameraYaw -= deltaX * 0.006;
});

function stopCameraDrag(event) {
    if (event.pointerId !== cameraDragPointerId) {
        return;
    }

    cameraDragPointerId = null;
    renderer.domElement.style.cursor = "";
}

renderer.domElement.addEventListener("pointerup", stopCameraDrag);
renderer.domElement.addEventListener("pointercancel", stopCameraDrag);

const gameMenu = document.querySelector("#game-menu");
const gameOverMenu = document.querySelector("#game-over-menu");
const playButton = document.querySelector("#play-button");
const restartButton = document.querySelector("#restart-button");
const cameraToggleButton = document.querySelector("#camera-toggle");
const cameraHint = document.querySelector("#camera-hint");

// ===== Loading screen =====
// Overlay tampil sejak awal; progres dilacak LoadingManager (texture + GLTF).
const loadingOverlay = document.querySelector("#loading");
const loadingBarFill = document.querySelector("#loading-bar-fill");
const loadingBar = loadingOverlay.querySelector(".loading-bar");
const loadingStatus = document.querySelector("#loading-status");

function setLoadingProgress(loaded, total) {
    const percent = total > 0 ? Math.round((loaded / total) * 100) : 0;
    loadingBarFill.style.width = `${percent}%`;
    loadingBar.setAttribute("aria-valuenow", String(percent));
    loadingStatus.textContent = `Memuat aset… ${percent}%`;
}

let assetsReady = false;
let assetsFailed = false;

function hideLoadingOverlay() {
    loadingOverlay.hidden = true;
    loadingBarFill.style.width = "100%";
    enablePlayButton();
}

function showLoadingError(message) {
    assetsFailed = true;
    loadingStatus.textContent = message;
    loadingStatus.classList.add("loading-status-error");
    loadingBar.classList.add("loading-bar-error");
}

loadingManager.onProgress = (url, loaded, total) => {
    setLoadingProgress(loaded, total);
};

loadingManager.onLoad = () => {
    assetsReady = true;
    hideLoadingOverlay();
};

loadingManager.onError = (url) => {
    console.error(`Gagal memuat aset: ${url}`);
    showLoadingError(
        `Gagal memuat aset: ${url}. Coba muat ulang halaman.`
    );
};

// Preload texture juga (menggunakan manager yang sama).
preloadTextures().then(() => {
    // Jika semua asset GLTF sudah selesai lebih dulu, manager.onLoad
    // mungkin sudah terpicu; pastikan overlay tetap tersembunyi.
    if (assetsReady && !assetsFailed) {
        hideLoadingOverlay();
    }
    enablePlayButton();
});

function enablePlayButton() {
    playButton.disabled = false;
}

// Mulai game hanya setelah semua texture selesai dimuat (atau fallback).
playButton.disabled = true;

playButton.addEventListener("click", () => {
    gameStarted = true;
    gameMenu.hidden = true;
    cameraHint.hidden = false;
    renderer.domElement.style.cursor = "grab";
    isPovCamera = true;
    cameraToggleButton.hidden = false;
    cameraToggleButton.setAttribute("aria-pressed", "true");
    cameraToggleButton.setAttribute("aria-label", "Aktifkan kamera normal");
    cameraToggleButton.title = "Aktifkan kamera normal";
    updateCameraPosition();
});

cameraToggleButton.addEventListener("click", () => {
    isPovCamera = !isPovCamera;
    const nextModeLabel = isPovCamera ? "kamera normal" : "kamera ikuti ayam";
    cameraToggleButton.setAttribute("aria-label", `Aktifkan ${nextModeLabel}`);
    cameraToggleButton.title = `Aktifkan ${nextModeLabel}`;
    cameraToggleButton.setAttribute("aria-pressed", String(isPovCamera));
    updateCameraPosition();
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
    povCamera.aspect = width / height;
    povCamera.updateProjectionMatrix();
})

//USER
function animate(frameTime){
    requestAnimationFrame(animate)
    const delta = previousFrameTime === 0
        ? 0
        : Math.min((frameTime - previousFrameTime) / 1000, 0.05)
    previousFrameTime = frameTime

    if (collisionAnimation) {
        collisionAnimation.elapsed = Math.min(
            collisionAnimation.elapsed + delta,
            collisionAnimationDuration
        );
        const progress = collisionAnimation.elapsed / collisionAnimationDuration;
        const easedProgress = progress * progress * (3 - 2 * progress);
        const tipAngle = (Math.PI / 2) * easedProgress;
        player.position.x = collisionAnimation.startX
            + collisionAnimation.direction * 12 * easedProgress;
        player.position.y = collisionAnimation.startY;
        player.position.z = Math.sin(Math.PI * progress) * 5
            + collisionAnimation.tipHeight * Math.sin(tipAngle);
        player.rotation.y = collisionAnimation.startRotationY
            - collisionAnimation.direction * tipAngle;
        player.rotation.z = collisionAnimation.startRotationZ
            + collisionAnimation.direction * (Math.PI / 6) * easedProgress;
        updateVehicleExplosion(collisionAnimation.explosion, progress);
        updateChickenHitEffect(collisionAnimation.hitEffect, progress);
        updateCameraPosition();

        if (progress === 1) {
            player.position.z = collisionAnimation.tipHeight;
            for (const effect of [
                collisionAnimation.explosion.group,
                collisionAnimation.hitEffect.group,
            ]) {
                scene.remove(effect);
                effect.traverse((object) => {
                    if (object.isMesh) {
                        object.geometry.dispose();
                        object.material.dispose();
                    }
                });
            }
            collisionAnimation = null;
            cameraToggleButton.hidden = true;
            cameraHint.hidden = true;
            gameOverMenu.hidden = false;
        }
    }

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

    if (gameStarted || collisionAnimation || !gameOverMenu.hidden) {
        for (const vehicle of vehicles) {
            vehicle.position.x += carSpeed * delta
            if (vehicle.position.x > roadMaxX) {
                vehicle.position.x = roadMinX
            }
        }

        // Perbarui grid spatial setelah semua kendaraan bergerak.
        clearSpatialGrid();
        for (const vehicle of vehicles) {
            insertIntoGrid(vehicle);
        }
    }

    if (gameStarted) {
        checkVehicleCollision();
    }

    cameraYaw = THREE.MathUtils.damp(cameraYaw, targetCameraYaw, 16, delta);
    updateCameraPosition();

    const activeCamera = isPovCamera ? povCamera : camera;
    // Update LOD bangunan background berdasarkan jarak ke kamera aktif
    // (pohon sudah memakai InstancedMesh, bukan LOD per objek).
    for (const lod of lodObjects) {
        lod.update(activeCamera);
    }
    skyDome.position.copy(activeCamera.position);
    skyTime.value += delta;
    renderer.render(scene, activeCamera)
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
    lodObjects.push(building);
});
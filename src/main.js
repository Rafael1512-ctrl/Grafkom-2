import * as THREE from "three"
import { player, updateWalkAnimation, playerBlobShadow, updateBlobShadowPosition } from "./components/ayam.js";
import { buatBangunan } from "./components/bangunan.js";
import { initTreeField, addTree, resetTreeField } from "./components/pohon.js";
import { Rumput } from "./components/rumput.js";
import { initializeMap, map, renderMapUntil } from "./components/map.js";
import { Kamera } from "./components/kamera.js";
import { preloadTextures, loadingManager } from "./assetLoader.js";
import { acquireVehicle, releaseVehicle, prewarm } from "./vehiclePool.js";
import { clearSpatialGrid, insertIntoGrid, queryGrid } from "./spatialGrid.js";
import { audioManager } from "./audio.js";
import { maxTileIndex, minTileIndex, tileSize, SHADOW_MAP_SIZE, SHADOW_CAMERA_EXTENT, FOG_CONFIG, POST_CONFIG, DENSITY_CONFIG, AUDIO_CONFIG, AUDIO_ENABLED } from "./constants.js";


const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9bd5f3);

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Tambahkan fog agar ujung jalan tidak terpotong tiba-tiba dan warnanya menyatu dengan langit.
// Langkah:
// 1. Cek apakah scene.fog sudah ada atau sedang dimatikan.
// 2. Gunakan THREE.Fog (linear) atau THREE.FogExp2. Pilih yang paling sesuai dengan jarak pandang game.
// 3. Samakan warna fog dengan warna horizon skybox.
// 4. Simpan warna, near, dan far di config file (FOG_CONFIG).
// Batasan: jangan ubah skybox atau warna lighting. Pastikan fog tidak menghilangkan ayam di area dekat.
// Output: file yang diubah, kode lengkap, cara menguji (ujung jalan menyatu dengan langit, ayam tetap jelas), dan penjelasan dengan analogi kabut pagi.
// Kabut linear: ujung peta yang ter-render (terpotong) berubah bertahap
// menjadi warna horizon langit, sehingga potongan tak terlihat.
// near/far/warna dari FOG_CONFIG (constants.js).
scene.fog = new THREE.Fog(
    FOG_CONFIG.color,
    FOG_CONFIG.near,
    FOG_CONFIG.far
);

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
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Aktifkan kembali frustum culling pada sky dome yang sebelumnya dimatikan di main.js.
// Langkah:
// 1. Cek kenapa culling dimatikan; periksa ukuran geometry dan posisi pusatnya terhadap kamera.
// 2. Jika perlu, perbaiki bounding sphere atau posisikan sky dome mengikuti kamera.
// 3. Ubah frustumCulled menjadi true dan pastikan sky dome tidak hilang saat kamera bergerak atau berputar.
// Batasan: jangan ubah tampilan sky dome.
// Output: file yang diubah, kode perubahan, alasan culling sebelumnya dimatikan, dan cara menguji dengan memutar kamera ke segala arah.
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
// AudioListener di kedua kamera: posisi mendengar = posisi kamera aktif.
const cameraAudioListener = new THREE.AudioListener();
camera.add(cameraAudioListener);
povCamera.add(cameraAudioListener);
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

// Tone mapping & color space (color grading ringan tanpa post-processing):
// - ACESFilmicToneMapping menekan highlight & menaikkan kontras alami
//   sehingga warna tidak terlihat jenuh/flat.
// - outputColorSpace SRGB wajib agar hasil akhir dikonversi benar ke layar.
// - Exposure dari config agar mudah disesuaikan.
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Warna scene terlalu jenuh dan merata. Atur tone mapping dan color grading ringan.
// Langkah:
// 1. Set renderer.toneMapping = THREE.ACESFilmicToneMapping dan renderer.toneMappingExposure (nilai awal 1.0, sesuaikan).
// 2. Pastikan renderer.outputColorSpace = SRGBColorSpace.
// 3. Tambahkan post-processing ringan (vignette dan sedikit kontras) jika proyek sudah memakai EffectComposer. Jika belum, jelaskan dulu apakah perlu menambahkan dependency baru.
// 4. Simpan nilai exposure dan vignette di config.
// Batasan: jangan ganti library besar tanpa alasan. Jika memasang post-processing, jelaskan dampaknya ke FPS.
// Output: file yang diubah, kode lengkap, cara menguji (bandingkan screenshot sebelum dan sesudah), dan penjelasan dengan analogi filter foto di kamera HP.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = POST_CONFIG.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;

scene.add(new THREE.AmbientLight(0xffffff, 0.6));

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Kurangi ukuran shadow map dari 2048x2048 menjadi 1024x1024.
// Langkah:
// 1. Cari di main.js semua pemanggilan light.shadow.mapSize.set(...).
// 2. Ganti ke 1024x1024. Simpan nilainya sebagai konstanta (misal SHADOW_MAP_SIZE) di file config.
// 3. Sesuaikan light.shadow.camera (left, right, top, bottom, near, far) agar area bayangan tetap menutupi area bermain tanpa berlebihan.
// 4. Pastikan bayangan ayam, pohon, dan kendaraan tetap muncul dan tidak terpotong.
// Batasan: jangan ubah posisi light, warna, atau fitur lain.
// Output: file yang diubah dan alasannya, kode perubahan, cara menguji (bandingkan kualitas bayangan dan FPS sebelum-sesudah), dan penjelasan step-by-step dengan analogi sederhana tentang kenapa ukuran shadow map memengaruhi performa.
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
// Dengan map 1024 untuk extent 2000 unit, 1 texel ≈ 2 unit dunia;
// normalBias mencegah "bopeng" (shadow acne) tanpa memicu peter-panning.
light.shadow.normalBias = 2;
light.shadow.bias = -0.0005;
light.shadow.camera.updateProjectionMatrix();
scene.add(light);

scene.add(player);
// Blob shadow ayam di tanah (mengikuti posisi ayam via updateBlobShadowPosition).
scene.add(playerBlobShadow);
const playerStartRow = 0;
const roadRowIndex = playerStartRow + 1;
// Semua baris jalan yang pernah di-generate — dipakai untuk menghitung
// bonus waktu per lajur jalan yang dilalui ayam.
const knownRoadRows = new Set();
// Field pohon terinstansi: satu InstancedMesh per bagian model pohon.
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti pembuatan pohon satu per satu (promise per pohon) dengan THREE.InstancedMesh.
// Langkah:
// 1. Cari loader pohon dan cara setiap pohon dibuat dan diposisikan.
// 2. Load model pohon sekali, lalu buat InstancedMesh dengan jumlah instance sesuai kebutuhan.
// 3. Atur posisi, rotasi, dan skala tiap instance dengan setMatrixAt() dan instanceMatrix.needsUpdate = true.
// 4. Jika pohon punya beberapa mesh atau material, buat InstancedMesh untuk tiap bagian.
// Batasan: pohon yang ditabrak atau di-fade (fitur transparansi) harus tetap bisa dikontrol. Jika perlu, tandai instance yang terhalang atau pisahkan pohon yang perlu transparansi dari yang statis, dan jelaskan keputusanmu.
// Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti mencetak satu stempel yang sama berkali-kali, bukan menggambar ulang setiap kali), dan cara menguji (jumlah draw calls turun, posisi pohon sama seperti sebelumnya).
scene.add(initTreeField());
scene.add(Rumput(-2));
scene.add(Rumput(-1));
scene.add(Rumput(playerStartRow));
initializeMap(roadRowIndex);
scene.add(map);
const rowsAhead = 20;
const initialTileRows = renderMapUntil(playerStartRow + rowsAhead);
initialTileRows.roadRows.forEach((roadRow) => knownRoadRows.add(roadRow));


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

// Kecepatan kendaraan per mode (unit dunia per detik — ubah angka di sini).
const DIFFICULTY_SPEEDS = {
    easy: 150,
    normal: 250,
    hard: 350,
    nightmare: 450,
};

let selectedDifficulty = "normal";
let carSpeed = DIFFICULTY_SPEEDS[selectedDifficulty];
const moveDuration = 0.24;
let previousFrameTime = 0;
let lastFrameDelta = 0;
let playerMove = null;
let collisionAnimation = null;
let paused = false;

// Transisi fade overlay menu (start/jeda/game over).
const OVERLAY_FADE_MS = 260;
// Timer hide yang tertunda per overlay — showOverlay harus MEMBATALKANNYA,
// kalau tidak, hidden = true yang tertunda menyembunyikan menu yang baru
// saja ditampilkan (tombol "tidak terlihat" padahal state jeda aktif).
const overlayHideTimers = new Map();

function showOverlay(el) {
    const pendingHide = overlayHideTimers.get(el);
    if (pendingHide !== undefined) {
        clearTimeout(pendingHide);
        overlayHideTimers.delete(el);
    }
    el.hidden = false;
    el.classList.remove("overlay-fade-out");
    el.classList.add("overlay-fade-in");
}

function hideOverlay(el) {
    if (el.hidden) {
        return;
    }
    el.classList.add("overlay-fade-out");
    const hideTimer = setTimeout(() => {
        el.hidden = true;
        el.classList.remove("overlay-fade-out");
        overlayHideTimers.delete(el);
    }, OVERLAY_FADE_MS);
    overlayHideTimers.set(el, hideTimer);
}
const vehicles = [];
const lodObjects = [];
const playerBounds = new THREE.Box3();
// Bounding player relatif terhadap posisinya (dihitung sekali), untuk
// update murah per frame: copy + translate, tanpa setFromObject().
const playerBoundsRelative = new THREE.Box3();
let playerBoundsReady = false;
// Scratch vector bersama (hindari alokasi di dalam loop per frame):
// dipakai oleh kamera, collision, dan perhitungan box.
const _negateVector = new THREE.Vector3();
const _cameraOffset = new THREE.Vector3();
const _povTarget = new THREE.Vector3();
const _collisionVector = new THREE.Vector3();
const treeTiles = new Set();
let gameStarted = false;
const collisionAnimationDuration = 1.1;

function getTileKey(tileIndex, rowIndex) {
    return `${tileIndex}:${rowIndex}`;
}

function randomInteger(minimum, maximum) {
    return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

// Zona kepadatan untuk sebuah baris: pilih zona berdasarkan jarak baris
// dari baris player (dalam tile). Dipakai kendaraan & pohon.
let currentRow = 0; // diperbarui saat player bergerak
function getDensityZone(rowIndex) {
    const distance = Math.abs(rowIndex - currentRow);
    for (const zone of DENSITY_CONFIG.zones) {
        if (distance <= zone.maxDistanceTiles) {
            return zone;
        }
    }
    return DENSITY_CONFIG.zones[DENSITY_CONFIG.zones.length - 1];
}

// Jumlah kendaraan per lajur untuk baris ini (dari zona kepadatan).
function getVehicleCountFor(rowIndex) {
    return getDensityZone(rowIndex).vehicleCount;
}

// Buat posisi kendaraan yang TERDISTRIBUSI merata di loop jalan dengan
// jarak minimum antar kendaraan terjamin (tidak bertumpuk).
// slotWidth = ukuran slot milik tiap kendaraan; posisi acak di dalam
// slot, dengan pengecekan jarak ke kendaraan yang sudah ditempatkan.
function placeVehicleX(count, rowIndex, rng) {
    const minGap = DENSITY_CONFIG.vehicleMinGap;
    const edgeMargin = DENSITY_CONFIG.vehicleEdgeMargin;
    const usableWidth = carLoopWidth - edgeMargin * 2;
    const slotWidth = usableWidth / count;

    const placedX = [];
    const positions = [];

    for (let index = 0; index < count; index += 1) {
        const slotStart = roadMinX + edgeMargin + index * slotWidth;
        const jitter = rng() * Math.max(0, slotWidth - minGap);
        let x = slotStart + jitter;

        // Cek jarak ke semua kendaraan yang sudah ditempatkan di lajur ini;
        // jika bertabrakan (termasuk wrap-around loop), geser ke posisi
        // tengah slot sebagai jaminan jarak minimum.
        const slotCenter = slotStart + slotWidth / 2;
        let conflict = false;
        for (const other of placedX) {
            let gap = Math.abs(x - other);
            const wrapGap = carLoopWidth - gap;
            if (Math.min(gap, wrapGap) < minGap) {
                conflict = true;
                break;
            }
        }
        if (conflict) {
            x = slotCenter;
        }

        placedX.push(x);
        positions.push(x);
    }

    return positions;
}

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Terapkan object pooling untuk kendaraan agar tidak dibuat dan dihapus terus-menerus.
// Langkah:
// 1. Cari di main.js bagian pembuatan dan penghapusan kendaraan (vehicles).
// 2. Buat modul vehiclePool.js dengan fungsi acquireVehicle(), releaseVehicle(vehicle), dan prewarm(n).
// 3. Saat kendaraan keluar layar, kembalikan ke pool (visible = false, reset posisi dan kecepatan), jangan dihapus dari scene.
// 4. Saat butuh kendaraan baru, ambil dari pool dulu. Buat baru hanya jika pool kosong.
// Batasan: perilaku gerak dan spawn kendaraan harus sama seperti sebelumnya.
// Output: file yang dibuat/diubah, kode lengkap, penjelasan step-by-step (analogi yang paling jelas), dan cara menguji (tidak ada lonjakan memori di Memory panel, gerak kendaraan normal).
function spawn_vehicles(rowIndices) {
    for (const rowIndex of rowIndices) {
        const count = getVehicleCountFor(rowIndex);
        const positions = placeVehicleX(count, rowIndex, Math.random);

        for (let index = 0; index < count; index += 1) {
            const isTruck = Math.random() < 0.3;
            const vehicle = acquireVehicle(isTruck);

            vehicle.position.set(positions[index], rowIndex * tileSize, 0);
            vehicle.rotation.x = Math.PI / 2;
            vehicle.userData.isTruck = isTruck;

            // Siapkan container collision box (Box3 dihitung lazy di
            // checkVehicleCollision, setelah model GLTF termuat —
            // karena pasangModelKendaraan bersifat async).
            if (!vehicle.userData.collisionBox) {
                vehicle.userData.collisionBox = new THREE.Box3();
                vehicle.userData.collisionBoxRelative = new THREE.Box3();
                vehicle.userData.collisionBoxComputed = false;
            }

            scene.add(vehicle);
            vehicles.push(vehicle);
        }
    }
}

// Daftar tile yang tersedia dipakai ulang antar baris (di-reset dengan
// length = 0, bukan dialokasikan baru) — spawn_pohon dipanggil tiap pemain maju.
const availableTileIndices = [];

function spawn_pohon(grassRows) {
    for (const rowIndex of grassRows) {
        const zone = getDensityZone(rowIndex);
        const treeCount = randomInteger(zone.treeMin, zone.treeMax);

        availableTileIndices.length = 0;
        for (let tileIndex = minTileIndex; tileIndex <= maxTileIndex; tileIndex += 1) {
            availableTileIndices.push(tileIndex);
        }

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

// orbitCameraOffset menulis hasil ke vector SCRATCH yang diberikan
// (bukan mengembalikan Vector3 baru) — fungsi ini dipanggil beberapa kali
// per frame dari updateCameraPosition.
function orbitCameraOffset(x, y, z, yaw, target) {
    const horizontalDistance = Math.hypot(x, y);
    const azimuth = Math.atan2(y, x) + yaw;
    return target.set(
        horizontalDistance * Math.cos(azimuth),
        horizontalDistance * Math.sin(azimuth),
        z
    );
}

function updateCameraPosition() {
    if (isPovCamera) {
        _povTarget.set(
            player.position.x,
            player.position.y + 8,
            player.position.z + 4
        );
        orbitCameraOffset(36, -28, 20, cameraYaw, _cameraOffset);
        povCamera.position.set(
            _povTarget.x + _cameraOffset.x,
            _povTarget.y + _cameraOffset.y,
            _povTarget.z + _cameraOffset.z
        );
        povCamera.up.set(0, 0, 1);
        povCamera.lookAt(_povTarget);
        return;
    }

    const targetX = THREE.MathUtils.clamp(
        player.position.x,
        cameraMinTargetX,
        cameraMaxTargetX
    );

    orbitCameraOffset(
        cameraFollowOffset.x,
        cameraFollowOffset.y,
        cameraFollowOffsetZ,
        cameraYaw,
        _cameraOffset
    );
    camera.position.x = targetX + _cameraOffset.x;
    camera.position.y = player.position.y + _cameraOffset.y;
    camera.position.z = _cameraOffset.z;
    camera.lookAt(targetX, player.position.y, 0);
}

// ===== Aset efek tabrakan — dibangun SEKALI, dipakai ulang =====
// Geometri, material, arah api/asap, dan quaternion api tidak berubah antar
// tabrakan: semua di-precompute di sini. createVehicleExplosion /
// createChickenHitEffect di bawah hanya menyusun Group + Mesh baru dari
// aset ini, sehingga tidak ada geometry/material/Vector3 baru per tabrakan.
function buildExplosionAssets() {
    const flameColors = [0xff3415, 0xff6818, 0xffa51f, 0xffe14a];
    const smokeColors = [0x51483e, 0x716050];
    const upVector = new THREE.Vector3(0, 1, 0);

    const makeBasic = (color, opacity) => new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
    });

    // Api: hanya 12 varian ConeGeometry unik (3 radius × 4 tinggi).
    const coneGeometries = [];
    for (let radiusVariant = 0; radiusVariant < 3; radiusVariant += 1) {
        for (let heightVariant = 0; heightVariant < 4; heightVariant += 1) {
            coneGeometries.push(
                new THREE.ConeGeometry(
                    1.3 + radiusVariant * 0.35,
                    6 + heightVariant * 2,
                    6
                )
            );
        }
    }

    const flameMaterials = flameColors.map((color) => makeBasic(color, 1));

    const flames = [];
    for (let index = 0; index < 24; index += 1) {
        const angle = (index / 24) * Math.PI * 2;
        const velocity = new THREE.Vector3(
            Math.cos(angle) * (10 + (index % 4) * 2),
            Math.sin(angle) * (10 + (index % 4) * 2),
            7 + (index % 5) * 2
        );
        flames.push({
            geometry: coneGeometries[(index % 3) * 4 + (index % 4)],
            material: flameMaterials[index % flameMaterials.length],
            velocity,
            quaternion: new THREE.Quaternion().setFromUnitVectors(
                upVector,
                velocity.clone().normalize()
            ),
        });
    }

    // Asap: satu geometri sphere bersama + dua material warna.
    const smokeGeometry = new THREE.SphereGeometry(1, 8, 6);
    const smokeMaterials = smokeColors.map((color) => makeBasic(color, 0));
    const smoke = [];
    for (let index = 0; index < 10; index += 1) {
        const angle = (index / 10) * Math.PI * 2;
        smoke.push({
            geometry: smokeGeometry,
            material: smokeMaterials[index % smokeMaterials.length],
            velocity: new THREE.Vector3(
                Math.cos(angle) * (4 + (index % 3) * 2),
                Math.sin(angle) * (4 + (index % 3) * 2),
                8 + (index % 4) * 2
            ),
        });
    }

    // Splat + droplet efek tabrakan ayam.
    const dropletGeometry = new THREE.SphereGeometry(0.7, 7, 5);
    const dropletMaterials = [
        makeBasic(0xc92230, 0.95),
        makeBasic(0x8f1422, 0.95),
    ];
    const droplets = [];
    for (let index = 0; index < 9; index += 1) {
        const angle = (index / 9) * Math.PI * 2;
        droplets.push({
            geometry: dropletGeometry,
            material: dropletMaterials[index % dropletMaterials.length],
            velocity: new THREE.Vector3(
                Math.cos(angle) * (5 + (index % 3) * 2),
                Math.sin(angle) * (5 + (index % 3) * 2),
                4 + (index % 4) * 2
            ),
        });
    }

    return {
        flashGeometry: new THREE.SphereGeometry(1, 12, 8),
        flashMaterial: makeBasic(0xff4a12, 0.9),
        coreGeometry: new THREE.SphereGeometry(1, 10, 8),
        coreMaterial: makeBasic(0xfff29a, 1),
        splatGeometry: new THREE.CircleGeometry(1, 12),
        splatMaterial: makeBasic(0xb51d2a, 0.8),
        flames,
        smoke,
        droplets,
    };
}

const explosionAssets = buildExplosionAssets();

// Efek tabrakan: Group + Mesh baru per tabrakan (object JS ringan),
// tetapi SEMUA geometry/material/velocity/quaternion diambil dari aset
// yang sudah dibangun di atas.
function createVehicleExplosion(position) {
    const group = new THREE.Group();
    group.position.copy(position);

    const flash = new THREE.Mesh(
        explosionAssets.flashGeometry,
        explosionAssets.flashMaterial
    );
    group.add(flash);

    const core = new THREE.Mesh(
        explosionAssets.coreGeometry,
        explosionAssets.coreMaterial
    );
    group.add(core);

    const flames = [];
    for (const asset of explosionAssets.flames) {
        const mesh = new THREE.Mesh(asset.geometry, asset.material);
        mesh.quaternion.copy(asset.quaternion);
        group.add(mesh);
        flames.push({ mesh, velocity: asset.velocity });
    }

    const smoke = [];
    for (const asset of explosionAssets.smoke) {
        const mesh = new THREE.Mesh(asset.geometry, asset.material);
        group.add(mesh);
        smoke.push({ mesh, velocity: asset.velocity });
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
        explosionAssets.splatGeometry,
        explosionAssets.splatMaterial
    );
    splat.scale.setScalar(0.15);
    group.add(splat);

    const droplets = [];
    for (const asset of explosionAssets.droplets) {
        const mesh = new THREE.Mesh(asset.geometry, asset.material);
        mesh.scale.set(0.65, 0.85, 1.2);
        group.add(mesh);
        droplets.push({ mesh, velocity: asset.velocity });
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

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti pengecekan collision O(n) di checkVehicleCollision() (main.js) dengan grid-based spatial partitioning.
// Langkah:
// 1. Baca fungsi checkVehicleCollision() dan cara playerBounds serta vehicleBounds dibuat.
// 2. Buat modul spatialGrid.js: bagi area jalan menjadi sel grid berukuran tetap, lalu masukkan setiap kendaraan ke sel berdasarkan posisinya.
// 3. Saat pengecekan, hanya cek kendaraan di sel tempat player berada dan sel sekitarnya.
// 4. Gunakan ukuran sel yang disimpan sebagai konstanta.
// Batasan: hasil deteksi tabrakan harus sama. Jangan ubah logika game over.
// Output: file yang dibuat/diubah, kode lengkap, penjelasan step-by-step (analogi: seperti membagi kota menjadi blok agar mudah mencari alamat), dan cara menguji (player tetap mati saat tertabrak di setiap lajur, dan cek jumlah pengecekan sebelum-sesudah).
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Collision check berjalan setiap frame untuk semua kendaraan dengan setFromObject(). Kurangi biayanya.
// Langkah:
// 1. Cari checkVehicleCollision() dan semua pemanggilan setFromObject().
// 2. Ganti setFromObject() dengan Box3 yang dihitung sekali per kendaraan, lalu diupdate dengan posisi saja.
// 3. Hanya cek kendaraan yang berada di lajur dekat player (filter berdasarkan posisi Z atau X).
// 4. Hindari alokasi Box3 baru di setiap frame (buat sekali di awal).
// Batasan: hasil deteksi tabrakan harus sama. Jangan ubah logika game over.
// Output: file yang diubah, kode lengkap, cara menguji (tabrakan tetap terdeteksi di semua lajur, FPS membaik), dan penjelasan dengan analogi memeriksa tiket hanya untuk penumpang di gerbong yang sama.
function checkVehicleCollision() {
    // Bounding player: dihitung SEKALI secara lazy (setelah model termuat),
    // disimpan relatif terhadap posisi, lalu tiap frame cukup di-translate
    // mengikuti posisi player — tanpa setFromObject() yang men-traverse
    // seluruh hierarki mesh setiap frame.
    if (!playerBoundsReady) {
        if (player.children.length === 0) {
            return; // model belum termuat — tidak ada yang bisa ditabrak
        }
        playerBounds.setFromObject(player);
        _negateVector.copy(player.position).negate();
        playerBoundsRelative.copy(playerBounds).translate(_negateVector);
        playerBoundsReady = true;
    } else {
        playerBounds.copy(playerBoundsRelative).translate(player.position);
    }

    // Spatial partitioning: hanya uji kendaraan di sel player + tetangga.
    const candidates = queryGrid(player.position.x, player.position.y);

    for (const vehicle of candidates) {
        // Box kendaraan: dihitung SEKALI (saat model GLTF sudah termuat),
        // disimpan relatif terhadap posisi, lalu tiap frame hanya di-translate.
        // Kendaraan rigid: rotasi (π/2) dan bentuknya tidak pernah berubah.
        const data = vehicle.userData;
        if (!data.collisionBoxComputed && vehicle.children.length > 0) {
            vehicle.updateMatrixWorld(true);
            data.collisionBox.setFromObject(vehicle);
            _negateVector.copy(vehicle.position).negate();
            data.collisionBoxRelative.copy(data.collisionBox).translate(_negateVector);
            data.collisionBoxComputed = true;
        }

        if (!data.collisionBoxComputed) {
            continue; // model belum termuat untuk kendaraan ini — lewati
        }

        const vehicleBox = data.collisionBox
            .copy(data.collisionBoxRelative)
            .translate(vehicle.position);

        if (playerBounds.intersectsBox(vehicleBox)) {
            const playerSize = playerBounds.getSize(_collisionVector);
            gameStarted = false;
            playerMove = null;
            // Crash diputar dulu, musik & mesin berhenti, context suspend
            // setelahnya (tidak memotong suara crash).
            try {
                audioManager.gameOverAudio();
            } catch (error) {
                console.warn("gameOverAudio gagal:", error);
            }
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
                    vehicleBox.getCenter(_collisionVector)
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
        newTileRows.roadRows.forEach((roadRow) => knownRoadRows.add(roadRow));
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
    // Perbarui baris acuan zona kepadatan (dipakai getDensityZone).
    currentRow = Math.round(targetY / tileSize);
    return true;
}

function process_keyboard(event) {
    if (!gameStarted || paused || event.repeat) {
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

    // Gerakan pertama juga menutup tutorial (pemain sudah mulai bermain).
    hideCameraHint();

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

    // Interaksi kamera = pemain sudah mencoba hint; tutup tutorial.
    hideCameraHint();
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
const pauseMenu = document.querySelector("#pause-menu");
const playButton = document.querySelector("#play-button");
const restartButton = document.querySelector("#restart-button");
const gameOverStartButton = document.querySelector("#game-over-start-button");
const gameOverReasonElement = document.querySelector("#game-over-reason");
const gameOverDistanceElement = document.querySelector("#game-over-distance");
const gameOverTimeElement = document.querySelector("#game-over-time");
const gameOverBestElement = document.querySelector("#game-over-best");
const gameOverNewBestElement = document.querySelector("#game-over-new-best");
const pauseResumeButton = document.querySelector("#pause-resume-button");
const pauseRestartButton = document.querySelector("#pause-restart-button");
const pauseStartButton = document.querySelector("#pause-start-button");
const cameraToggleButton = document.querySelector("#camera-toggle");
const cameraHint = document.querySelector("#camera-hint");
const countdownOverlay = document.querySelector("#countdown-overlay");
const countdownNumberElement = document.querySelector("#countdown-number");

// ===== HUD jarak, timer, dan best =====
// - Jarak: 1 langkah maju = 1 meter (menggantikan skor lama yang bug —
//   player.position.y sudah = targetY saat fungsi dipanggil, sehingga
//   rowCrossed selalu 0).
// - Timer: 30 detik di awal, terus berkurang saat game berjalan (ayam diam
//   atau gerak kiri/kanan tetap memotong waktu), +2 detik setiap kali ayam
//   berhasil melewati satu lajur jalan.
// - Best: jarak terjauh sesi ini (di memori, reset per reload).
// Teks di-update HANYA saat nilai tampilan berubah, bukan setiap frame.
const hudElement = document.querySelector("#hud");
const hudDistanceElement = document.querySelector("#hud-distance");
const hudTimerElement = document.querySelector("#hud-timer");
const hudBestElement = document.querySelector("#hud-best");
const hudMuteButton = document.querySelector("#hud-mute");

const TIMER_START_SECONDS = 30.0;
const TIMER_BONUS_PER_ROAD_CROSS = 0.1;
const DISTANCE_STEP_METERS = 1; // 1 langkah maju = 1 meter
const COUNTDOWN_START_SECONDS = 3;

let distanceMeters = 0;
let bestDistanceMeters = 0;
let playDurationSeconds = 0;
let isNewBestRun = false;
let timerSeconds = TIMER_START_SECONDS;
let timerRunning = false;
let countdownRemaining = 0;
let lastShownCountdown = null;

// Cache nilai tampilan terakhir — update DOM hanya saat berubah.
let lastShownDistance = null;
let lastShownTimer = null;
let lastShownBest = null;

function renderHudDistance() {
    const value = `${distanceMeters} m`;
    if (value === lastShownDistance) {
        return;
    }
    lastShownDistance = value;
    hudDistanceElement.textContent = value;
    hudDistanceElement.classList.add("hud-score-pop");
    setTimeout(() => hudDistanceElement.classList.remove("hud-score-pop"), 180);
}

function renderHudTimer() {
    // Tampil dengan satu angka desimal, contoh: 28.2 s
    const value = `${timerSeconds.toFixed(1)} s`;
    if (value === lastShownTimer) {
        return;
    }
    lastShownTimer = value;
    hudTimerElement.textContent = value;

    // Peringatan visual saat waktu kritis.
    hudTimerElement.classList.toggle("hud-timer-critical", timerSeconds <= 5);
}

function renderHudBest() {
    const value = `${bestDistanceMeters} m`;
    if (value === lastShownBest) {
        return;
    }
    lastShownBest = value;
    hudBestElement.textContent = value;
}

// Kurangi waktu tiap frame (dipanggil dari animate dengan delta detik).
// Berjalan selama game aktif — ayam diam, maju, atau menyamping sama saja.
function updateHudTimer(delta) {
    if (!timerRunning || timerSeconds <= 0) {
        return;
    }

    timerSeconds = Math.max(0, timerSeconds - delta);
    renderHudTimer();

    // Waktu habis = game over (mengikuti alur yang sama dengan tabrakan).
    if (timerSeconds <= 0) {
        endGameByTimeout();
    }
}

function startHudTimer() {
    timerSeconds = TIMER_START_SECONDS;
    timerRunning = true;
    renderHudTimer();
}

function stopHudTimer() {
    timerRunning = false;
}

function renderCountdown() {
    const displayValue = Math.max(1, Math.ceil(countdownRemaining));
    if (displayValue === lastShownCountdown) {
        return;
    }
    lastShownCountdown = displayValue;
    countdownNumberElement.textContent = String(displayValue);
}

function startCountdown() {
    countdownRemaining = COUNTDOWN_START_SECONDS;
    lastShownCountdown = null;
    countdownOverlay.hidden = false;
    renderCountdown();
}

function updateCountdown(delta) {
    if (countdownRemaining <= 0) {
        return;
    }
    countdownRemaining = Math.max(0, countdownRemaining - delta);
    if (countdownRemaining > 0) {
        renderCountdown();
        return;
    }

    countdownOverlay.hidden = true;
    gameStarted = true;
    startHudTimer();
    try {
        audioManager.startGameplayAudio();
        scene.add(audioManager.engineNode);
        scene.add(audioManager.hornNode);
    } catch (error) {
        console.warn("Audio start gagal (game tetap jalan tanpa audio):", error);
    }
}

// ===== Klakson kendaraan yang mendekati ayam =====
// Saat kendaraan terdekat masuk radius trigger & cooldown habis, klakson
// posisional diputar dari posisi kendaraan itu (terdengar dari arahnya).
let hornCooldown = 0;

function triggerNearbyHorn() {
    hornCooldown = Math.max(0, hornCooldown - lastFrameDelta);
    if (hornCooldown > 0) {
        return;
    }

    let nearest = null;
    let nearestDistance = Infinity;
    for (const vehicle of vehicles) {
        const distance = vehicle.position.distanceTo(player.position);
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = vehicle;
        }
    }

    if (
        nearest &&
        nearestDistance <= AUDIO_CONFIG.horn.triggerDistance
    ) {
        audioManager.playHornAt(nearest.position);
        hornCooldown =
            AUDIO_CONFIG.horn.cooldownMin +
            Math.random() * AUDIO_CONFIG.horn.cooldownExtra;
    }
}

function showGameOverScreen(reasonText) {
    gameOverReasonElement.textContent = reasonText;
    gameOverDistanceElement.textContent = `${distanceMeters} m`;
    gameOverTimeElement.textContent = `${playDurationSeconds.toFixed(1)} dtk`;
    gameOverBestElement.textContent = `${bestDistanceMeters} m`;
    gameOverNewBestElement.hidden = !isNewBestRun;

    cameraToggleButton.hidden = true;
    cameraHint.hidden = true;
    hudElement.hidden = true;
    stopHudTimer();
    showOverlay(gameOverMenu);
    restartButton.focus();
}

// Waktu habis = game over — alur visual sama dengan game over
// tabrakan (tanpa ledakan/splat; ayam tetap berdiri).
function endGameByTimeout() {
    if (!gameStarted) {
        return;
    }
    gameStarted = false;
    playerMove = null;
    try {
        audioManager.stopGameplayAudio();
    } catch (error) {
        console.warn("stopGameplayAudio gagal:", error);
    }
    updateCameraPosition();
    showGameOverScreen("WAKTU HABIS");
}

// Ayam baru saja tiba di tujuan gerakan. Dipanggil SEBELUM player.position
// ditimpa target, dengan startX/startY asli sebagai argumen.
function onPlayerMoveFinished(startX, startY, targetX, targetY) {
    const startTileRow = Math.round(startY / tileSize);
    const endTileRow = Math.round(targetY / tileSize);

    // Jarak: hanya langkah MAJU (melewati lajur jalan) yang dihitung meter;
    // 1 langkah maju = 1 meter. Mundur/menyamping tidak menambah.
    if (endTileRow > startTileRow) {
        distanceMeters += DISTANCE_STEP_METERS * (endTileRow - startTileRow);
        if (distanceMeters > bestDistanceMeters) {
            bestDistanceMeters = distanceMeters;
            isNewBestRun = true;
            renderHudBest();
        }
        renderHudDistance();
        // Bunyi cluck pendek di setiap langkah maju (audio tidak boleh
        // menghentikan update game bila gagal).
        try {
            audioManager.playCluck();
        } catch (error) {
            console.warn("playCluck gagal:", error);
        }
    }

    // Bonus waktu: setiap LAJUR JALAN yang dilalui maju (+2 detik).
    const roadRowsBetween = countRoadRowsBetween(startTileRow, endTileRow);
    if (roadRowsBetween > 0 && timerRunning) {
        timerSeconds += TIMER_BONUS_PER_ROAD_CROSS * roadRowsBetween;
        renderHudTimer();
    }
}

// Hitung berapa baris jalan di antara dua baris tile (inklusif).
function countRoadRowsBetween(fromRow, toRow) {
    let count = 0;
    for (let row = fromRow; row <= toRow; row += 1) {
        if (knownRoadRows.has(row)) {
            count += 1;
        }
    }
    return count;
}

// ===== Jeda / mulai ulang / menu awal =====
function pauseGame() {
    if (!gameStarted || paused) {
        return;
    }
    paused = true;
    showOverlay(pauseMenu);
    pauseResumeButton.focus(); // Enter langsung melanjutkan
    renderer.domElement.style.cursor = "";
    // Audio ikut dijeda: context suspend (musik, mesin, sfx semua senyap).
    try {
        audioManager.suspend();
        audioManager.stopEngine();
    } catch (error) {
        console.warn("pause audio gagal:", error);
    }
}

function resumeGame() {
    if (!paused) {
        return;
    }
    paused = false;
    hideOverlay(pauseMenu);
    renderer.domElement.style.cursor = "grab";
    // Audio dilanjutkan bersamaan dengan game.
    try {
        audioManager.resume();
    } catch (error) {
        console.warn("resume audio gagal:", error);
    }
}

// Reset state game secara menyeluruh lalu langsung mulai permainan baru.
// Dipakai tombol Restart (jeda & game over) dan tombol Play di menu awal.
function startNewGame() {
    const checkedDifficulty = document.querySelector('input[name="difficulty"]:checked');
    if (checkedDifficulty && DIFFICULTY_SPEEDS[checkedDifficulty.value] !== undefined) {
        selectedDifficulty = checkedDifficulty.value;
    }
    carSpeed = DIFFICULTY_SPEEDS[selectedDifficulty];

    // 1) Kendaraan kembali ke pool (state instans direset saat spawn).
    for (const vehicle of vehicles.splice(0)) {
        releaseVehicle(vehicle, vehicle.userData.isTruck);
    }

    // 2) Pohon & tile pohon direset (field instansi dikosongkan).
    resetTreeField();
    treeTiles.clear();

    // 3) Efek tabrakan tersisa dikeluarkan dari scene (aset tetap dipakai ulang).
    if (collisionAnimation) {
        scene.remove(collisionAnimation.explosion.group);
        scene.remove(collisionAnimation.hitEffect.group);
        collisionAnimation = null;
    }

    // 4) Peta dibangun ulang dari awal; registry baris jalan ikut direset.
    initializeMap(roadRowIndex);
    knownRoadRows.clear();
    const tileRows = renderMapUntil(playerStartRow + rowsAhead);
    tileRows.roadRows.forEach((roadRow) => knownRoadRows.add(roadRow));
    spawn_vehicles(tileRows.roadRows);
    spawn_pohon(tileRows.grassRows);

    // 5) Player kembali ke titik & orientasi awal.
    player.position.set(playerStartTileIndex * tileSize, playerStartRow * tileSize, 0);
    player.rotation.set(0, 0, 0);
    updateWalkAnimation(0);
    playerMove = null;

    // 6) HUD: jarak 0, durasi 0, timer siap di 30 detik (mulai berkurang setelah countdown).
    distanceMeters = 0;
    playDurationSeconds = 0;
    isNewBestRun = false;
    renderHudDistance();
    currentRow = 0;
    stopHudTimer();
    timerSeconds = TIMER_START_SECONDS;
    renderHudTimer();

    // 7) Kamera kembali ke yaw awal.
    cameraYaw = 0;
    targetCameraYaw = 0;

    // 8) State game & UI (countdown 3 detik sebelum input & timer aktif).
    paused = false;
    gameStarted = false;
    hideOverlay(pauseMenu);
    hideOverlay(gameOverMenu);
    hideOverlay(gameMenu);
    hudElement.hidden = false;
    cameraToggleButton.hidden = false;
    cameraToggleButton.setAttribute("aria-pressed", String(isPovCamera));
    const toggleLabel = isPovCamera
        ? "Aktifkan kamera normal"
        : "Aktifkan kamera ikuti ayam";
    cameraToggleButton.setAttribute("aria-label", toggleLabel);
    cameraToggleButton.title = toggleLabel;
    cameraHint.hidden = true;

    // Audio: init saat interaksi Play agar lolos autoplay policy;
    // musik & mesin mulai berbunyi begitu countdown selesai.
    try {
        audioManager.init(cameraAudioListener);
        audioManager.resume();
    } catch (error) {
        console.warn("Audio init gagal (game tetap jalan tanpa audio):", error);
    }
    renderer.domElement.style.cursor = "grab";

    updateCameraPosition();
    updateBlobShadowPosition();
    startCountdown();
}

// Keyboard: Esc = Pause/Resume toggle saat bermain; Enter = konfirmasi
// tombol utama overlay yang sedang tampil (menu awal / jeda / game over).
window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        event.preventDefault();
        if (paused) {
            resumeGame();
            return;
        }
        if (gameStarted && gameOverMenu.hidden) {
            pauseGame();
        }
        return;
    }

    if (event.key !== "Enter") {
        return;
    }

    if (paused) {
        event.preventDefault();
        resumeGame();
        return;
    }
    if (gameStarted || countdownRemaining > 0) {
        return; // sedang bermain atau countdown — Enter tidak melakukan apa-apa
    }
    if (!gameOverMenu.hidden) {
        event.preventDefault();
        startNewGame(); // Enter = mulai ulang di layar game over
        return;
    }
    if (!gameMenu.hidden) {
        event.preventDefault();
        startNewGame(); // Enter = mulai permainan di menu awal
    }
});

// ===== Color grading: vignette overlay dari POST_CONFIG =====
// Overlay CSS di atas canvas (pointer-events none) — 0 biaya GPU render,
// tidak butuh EffectComposer/post-processing dependency.
const vignetteElement = document.querySelector("#vignette");
if (POST_CONFIG.vignette > 0) {
    vignetteElement.style.setProperty(
        "--vignette-strength",
        String(POST_CONFIG.vignette)
    );
} else {
    vignetteElement.hidden = true;
}

// ===== Loading screen =====
// Overlay tampil sejak awal; progres dilacak LoadingManager (texture + GLTF).
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Tambahkan loading screen yang tampil saat asset (texture, model GLTF, dan pohon) sedang dimuat.
// Langkah:
// 1. Buat elemen HTML overlay sederhana (misal div#loading) dengan teks dan progress bar, lalu styling dengan class CSS.
// 2. Gunakan THREE.LoadingManager untuk melacak progres semua loader.
// 3. Update progress bar sesuai onProgress.
// 4. Sembunyikan overlay dan mulai game saat onLoad dipanggil. Tangani onError dengan pesan yang jelas.
// Batasan: gunakan class CSS (bukan inline style) agar mudah dirawat. Desain sederhana tapi rapi dan seimbang.
// Output: file yang dibuat/diubah (HTML, CSS, JS), kode lengkap, penjelasan step-by-step, dan cara menguji (throttle jaringan di DevTools agar loading screen terlihat, dan pastikan game mulai setelah semua asset siap).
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

// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ganti loading texture yang langsung dipanggil (misal di jalan.js: new THREE.TextureLoader().load("/textures/road.jpg")) dengan sistem preloading terpusat.
// Langkah:
// 1. Cari semua pemanggilan TextureLoader di project.
// 2. Buat modul asset loader (misal assetLoader.js) yang memuat semua texture di awal lewat Promise.all dan menyimpannya di cache (Map).
// 3. Ubah jalan.js, rumput.js, dan file lain agar mengambil texture dari cache, bukan memuat ulang.
// 4. Mulai game setelah semua texture siap.
// Batasan: path texture tetap sama. Jangan ubah tampilan.
// Output: daftar file yang dibuat/diubah, kode lengkap modul loader, penjelasan step-by-step (analogi: seperti menyiapkan bahan masakan sebelum mulai memasak), dan cara menguji (tidak ada error 404, game mulai setelah texture siap).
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

// ===== Tutorial kamera singkat (papan petunjuk di pintu masuk) =====
// Hint tampil saat game mulai, lalu hilang otomatis: setelah 5 detik
// ATAU saat pemain memutar kamera (bukti sudah membaca & mencoba).
// Status disimpan di memori (bukan localStorage — reset per reload).
// Animasi fade out via class CSS (.camera-hint-fade-out).
const CAMERA_HINT_DURATION = 5000; // ms
const CAMERA_HINT_FADE_MS = 450;   // harus sinkron dengan transition CSS
let cameraHintTimer = null;
let cameraHintDismissed = false;

function hideCameraHint() {
    if (cameraHintDismissed) {
        return;
    }
    cameraHintDismissed = true;

    if (cameraHintTimer !== null) {
        clearTimeout(cameraHintTimer);
        cameraHintTimer = null;
    }

    // Fade out via class; elemen di-hidden setelah transisi selesai.
    cameraHint.classList.add("camera-hint-fade-out");
    setTimeout(() => {
        cameraHint.hidden = true;
    }, CAMERA_HINT_FADE_MS);
}

function scheduleCameraHint() {
    if (cameraHintDismissed) {
        return;
    }
    cameraHint.hidden = false;
    cameraHintTimer = setTimeout(hideCameraHint, CAMERA_HINT_DURATION);
}

// Tombol mute di HUD: toggle master gain (musik & semua sfx ikut sunyi).
hudMuteButton.addEventListener("click", () => {
    try {
        const muted = audioManager.toggleMute();
        hudMuteButton.setAttribute("aria-pressed", String(muted));
    } catch (error) {
        console.warn("toggleMute gagal:", error);
    }
});

// Mulai game hanya setelah semua texture selesai dimuat (atau fallback).
playButton.disabled = true;

playButton.addEventListener("click", () => {
    // Play = mulai permainan baru dengan state yang dibersihkan menyeluruh
    // (peta, kendaraan, pohon, player, HUD) — lihat startNewGame().
    startNewGame();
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
    // Restart = reset state menyeluruh + langsung main baru (tanpa reload).
    startNewGame();
});

function returnToStartMenu() {
    paused = false;
    countdownRemaining = 0;
    countdownOverlay.hidden = true;
    stopHudTimer();
    try {
        audioManager.stopGameplayAudio();
    } catch (error) {
        console.warn("stopGameplayAudio gagal:", error);
    }
    gameStarted = false;
    hideOverlay(pauseMenu);
    hideOverlay(gameOverMenu);
    showOverlay(gameMenu);
    hudElement.hidden = true;
    cameraToggleButton.hidden = true;
    cameraHint.hidden = true;
    renderer.domElement.style.cursor = "";
    playButton.focus();
}

pauseResumeButton.addEventListener("click", resumeGame);
pauseRestartButton.addEventListener("click", startNewGame);
pauseStartButton.addEventListener("click", returnToStartMenu);
gameOverStartButton.addEventListener("click", returnToStartMenu);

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
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ukur dulu bagian mana yang paling berat, lalu optimasi hanya bagian itu.
// Langkah:
// 1. Tambahkan pengukuran sederhana (performance.now() atau stats.js) untuk bagian game loop: update posisi, collision, render, dan loader.
// 2. Cari fungsi yang menghabiskan waktu paling banyak (jelaskan cara membacanya di Performance panel Chrome).
// 3. Usulkan 2 sampai 3 optimasi paling berdampak berdasarkan data, lalu terapkan satu per satu.
// 4. Hindari alokasi objek baru di dalam game loop (misal new THREE.Vector3() per frame). Gunakan objek yang sudah dibuat ulang.
// Batasan: jangan optimasi tanpa data. Jika perbedaannya kecil, sebutkan dan jangan ubah kodenya.
// Output: hasil pengukuran sebelum (tabel sederhana), optimasi yang diterapkan dengan alasannya, hasil sesudah, penjelasan step-by-step (analogi: seperti mencari macet di jalan dengan melihat peta dulu sebelum mengubah rute), dan cara menguji ulang.
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Ada geometry atau material yang dibuat di dalam loop atau fungsi yang dipanggil setiap frame. Pindahkan ke luar loop.
// Langkah:
// 1. Cari new THREE.BoxGeometry, PlaneGeometry, MeshLambertMaterial, dan sejenisnya di dalam animate() atau fungsi yang dipanggil per frame.
// 2. Pindahkan ke cache yang dibuat sekali.
// 3. Pastikan dispose() dipanggil hanya saat objek benar-benar dihapus.
// 4. Cek renderer.info.memory sebelum dan sesudah.
// Batasan: tampilan harus sama. Jangan mengubah urutan atau posisi objek.
// Output: daftar temuan (file dan baris), kode perubahan, cara menguji (renderer.info.memory stabil setelah 1 menit bermain), dan penjelasan dengan analogi cetakan kue yang dipakai ulang.
function animate(frameTime){
    requestAnimationFrame(animate)
    const delta = previousFrameTime === 0
        ? 0
        : Math.min((frameTime - previousFrameTime) / 1000, 0.05)
    previousFrameTime = frameTime
    lastFrameDelta = delta

    // PAUSED: dunia membeku (kendaraan, ayam, timer, tabrakan semua berhenti)
    // tetapi render TETAP berjalan — layar jeda menampilkan dunia beku,
    // dan kamera tetap bisa dinikmati berputar di belakang overlay.
    if (paused) {
        updateCameraPosition();

        const pausedCamera = isPovCamera ? povCamera : camera;
        for (const lod of lodObjects) {
            lod.update(pausedCamera);
        }
        skyDome.position.copy(pausedCamera.position);
        updateBlobShadowPosition();
        renderer.render(scene, pausedCamera);
        return;
    }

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
            // Geometry & material efek dipakai bersama antar tabrakan
            // (lihat explosionAssets) — cukup keluarkan dari scene,
            // JANGAN di-dispose di sini.
            scene.remove(collisionAnimation.explosion.group);
            scene.remove(collisionAnimation.hitEffect.group);
            collisionAnimation = null;
            showGameOverScreen("TERTABRAK KENDARAAN");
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
            // Panggil SEBELUM posisi ditimpa: skor jarak & bonus waktu butuh
            // titik awal yang asli (bug skor lama: startRow dibaca setelah
            // posisi sudah = target → selalu 0).
            onPlayerMoveFinished(
                playerMove.startX,
                playerMove.startY,
                playerMove.targetX,
                playerMove.targetY
            );
            player.position.set(playerMove.targetX, playerMove.targetY, 0);
            playerMove = null;
        }
    }

    if (gameStarted || collisionAnimation || !gameOverMenu.hidden || countdownRemaining > 0) {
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

    if (countdownRemaining > 0) {
        updateCountdown(delta);
    }

    if (gameStarted) {
        // ===== Update game inti (TIDAK boleh terganggu audio) =====
        playDurationSeconds += delta;
        checkVehicleCollision();
        // Timer berkurang tiap frame saat game berjalan (ayam diam pun).
        updateHudTimer(delta);
    }

    // ===== Update audio (terpisah & tahan-error: gagal = warn saja) =====
    // Audio hanya MEMBACA posisi player/kendaraan — tidak pernah mengubah
    // posisi, rotasi, scale, atau array vehicles.
    if (gameStarted) {
        try {
            audioManager.updateEngine(player, vehicles);
            triggerNearbyHorn();
        } catch (error) {
            console.warn("Audio update gagal (game tetap jalan):", error);
        }
    }

    cameraYaw = THREE.MathUtils.damp(cameraYaw, targetCameraYaw, 16, delta);
    updateCameraPosition();

    const activeCamera = isPovCamera ? povCamera : camera;
    // Update LOD bangunan background berdasarkan jarak ke kamera aktif
    // (pohon sudah memakai InstancedMesh, bukan LOD per objek).
    // AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
    // Tugas: Terapkan LOD sederhana untuk pohon dan objek jauh agar detail berkurang saat jarak ke kamera bertambah.
    // Langkah:
    // 1. Gunakan THREE.LOD untuk objek yang sudah ada (pohon, dan bangunan jika ada).
    // 2. Buat minimal dua level: detail tinggi di jarak dekat, detail rendah (atau geometry lebih sederhana) di jarak jauh.
    // 3. Simpan jarak threshold di config file.
    // 4. Pastikan LOD diupdate di game loop dengan lod.update(camera).
    // Batasan: jangan menurunkan kualitas objek di area dekat player.
    // Output: file yang diubah, kode lengkap, penjelasan step-by-step (analogi: seperti foto dengan resolusi tinggi saat dilihat dari dekat dan versi kecil saat dilihat dari jauh), dan cara menguji (jalankan kamera menjauh dan dekat, pastikan transisi tidak mencolok).
    for (const lod of lodObjects) {
        lod.update(activeCamera);
    }
    skyDome.position.copy(activeCamera.position);
    // Blob shadow ayam mengikuti posisi pemain setiap frame.
    updateBlobShadowPosition();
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

// ===== Latar tanah (panggung teater) =====
// Ground diperluas + memudar ke warna langit di tepinya (gradient
// vertex-color) sehingga tidak ada garis batas tanah yang terlihat:
// - fog menutupi area jauh (fog far 1000 < radius ground);
// - tepi ground berwarna sama dengan horizon langit → menyatu sempurna.
// AI-GEN - Project: Wild Cross (Three.js) di https://github.com/Rafael1512-ctrl/Grafkom-2/tree/main
// Tugas: Tepi peta terlihat jelas karena tanah berakhir. Tutup dengan fog, pagar, atau background ground yang lebih luas.
// Langkah:
// 1. Cek ukuran ground (misal plane 4000x4000) dan batas peta yang sebenarnya.
// 2. Pilih salah satu: perluas ground dengan fog menutup tepi, atau tambahkan pagar/pembatas visual di tepi.
// 3. Pastikan background ground tidak menyebabkan masalah frustum culling.
// Batasan: jangan ubah batas gameplay (player tetap tidak bisa keluar jalur).
// Output: file yang diubah, kode lengkap, cara menguji (kamera diputar ke tepi peta, tidak ada tepi yang terlihat), dan penjelasan dengan analogi panggung teater yang diberi latar.
const GROUND_SIZE = 8000;      // ±4000 unit dari pusat — jauh di balik fog far
const GROUND_EDGE_COLOR = 0xc9e8f7; // sama dengan warna horizon sky dome

const backgroundGround = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE),
    new THREE.MeshLambertMaterial({ color: 0xbaf455 })
);

// Gradient tepi: vertex colors dari hijau (tengah) ke warna langit (tepi).
// LambertMaterial vertexColors mencampur dengan warna dasar per vertex.
{
    const geometry = backgroundGround.geometry;
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);

    const grassColor = new THREE.Color(0xbaf455);
    const edgeColor = new THREE.Color(GROUND_EDGE_COLOR);
    const vertex = new THREE.Vector3();

    // Persegi → radius fade = setengah sisi (fade penuh di tepi persegi).
    const halfSize = GROUND_SIZE / 2;
    const fadeStart = halfSize * 0.55; // fade mulai di 55% jarak ke tepi

    for (let index = 0; index < position.count; index += 1) {
        vertex.fromBufferAttribute(position, index);
        const distance = Math.max(Math.abs(vertex.x), Math.abs(vertex.y));
        const t = THREE.MathUtils.clamp(
            (distance - fadeStart) / (halfSize - fadeStart),
            0,
            1
        );
        // Kurva halus (smoothstep) agar transisi tidak terlihat sebagai
        // garis lurus.
        const eased = t * t * (3 - 2 * t);
        const color = grassColor.clone().lerp(edgeColor, eased);
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
    }

    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    backgroundGround.material.vertexColors = true;
    backgroundGround.material.needsUpdate = true;
}

// Ground statis jauh di latar — tidak perlu di-update, tapi frustum culling
// tetap boleh bekerja (boundingSphere dihitung otomatis dari PlaneGeometry).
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
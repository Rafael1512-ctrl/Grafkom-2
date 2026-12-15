import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { loadingManager } from "../assetLoader.js"
import { LOD_ENABLED, LOD_CONFIG } from "../constants.js"
import { SimplifyModifier } from "three/addons/modifiers/SimplifyModifier.js"

const loader = new GLTFLoader(loadingManager)

const simplifier = new SimplifyModifier();
// Cache template hasil simplify per URL+rasio (modifier dijalankan sekali).
const simplifiedTemplateCache = new Map();

// Validasi geometry hasil simplify + hitung boundingSphere/boundingBox
// eksplisit. Tanpa ini frustum culling renderer crash (Sphere.copy membaca
// boundingSphere yang undefined) dan render loop mati setiap frame.
function finalizeSimplifiedGeometry(geometry, fallback) {
    const positions = geometry.attributes?.position;
    if (!positions || positions.count < 3) {
        console.warn("Geometry hasil simplify tidak valid, pakai geometri asli.");
        return fallback;
    }
    for (let index = 0; index < positions.array.length; index += 1) {
        if (!Number.isFinite(positions.array[index])) {
            console.warn("Geometry hasil simplify mengandung NaN, pakai geometri asli.");
            return fallback;
        }
    }
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
}

// Versi sederhana dari model yang sama: klon hierarki, ganti geometry dengan
// hasil SimplifyModifier. Material, pivot, dan proporsi tetap dari model asli.
function buildSimplifiedBuilding(rawScene, ratio) {
    const bare = rawScene.clone(true);
    bare.rotation.set(0, 0, 0);
    bare.position.set(0, 0, 0);
    bare.scale.setScalar(1);

    bare.traverse((object) => {
        if (object.isMesh) {
            const sourceGeometry = object.geometry.clone().toNonIndexed();
            const originalCount = sourceGeometry.attributes.position.count;
            const targetCount = Math.max(
                12,
                Math.floor(originalCount * (1 - ratio))
            );

            try {
                object.geometry = finalizeSimplifiedGeometry(
                    simplifier.modify(sourceGeometry, targetCount),
                    sourceGeometry
                );
            } catch (error) {
                console.warn("SimplifyModifier gagal, pakai geometri asli:", error);
                object.geometry = sourceGeometry;
            }
            object.castShadow = true;
            object.receiveShadow = true;
        }
    });

    return bare;
}

export function buatBangunan(url, targetHeight = 100) {
    const lod = new THREE.LOD()

    loader.load(
        url,
        (gltf) => {
            const model = gltf.scene
            model.rotation.set(Math.PI / 2, Math.PI, 0);
            model.updateMatrixWorld(true)

            const bounds = new THREE.Box3().setFromObject(model)
            const size = bounds.getSize(new THREE.Vector3())

            if (size.z <= 0) {
                console.error(`Tinggi model bangunan tidak valid: ${url}`)
                return
            }

            const scale = targetHeight / size.z
            const center = bounds.getCenter(new THREE.Vector3())

            model.scale.setScalar(scale)
            model.position.set(
                -center.x * scale,
                -center.y * scale,
                -bounds.min.z * scale
            )

            model.traverse((object) => {
                if (object.isMesh) {
                    object.castShadow = true
                    object.receiveShadow = true
                }
            })

            if (!LOD_ENABLED) {
                lod.addLevel(model, 0)
                return;
            }

            const { building, hysteresis } = LOD_CONFIG;

            // Level 0: model penuh (dekat)
            lod.addLevel(model, building.high)

            // Level 1 (jauh): versi disederhanakan dari model yang sama.
            const cacheKey = `${url}:0.7`;
            let simplifiedTemplate = simplifiedTemplateCache.get(cacheKey);
            if (!simplifiedTemplate) {
                simplifiedTemplate = buildSimplifiedBuilding(gltf.scene, 0.7);
                simplifiedTemplateCache.set(cacheKey, simplifiedTemplate);
            }

            const low = simplifiedTemplate.clone(true);
            low.rotation.set(Math.PI / 2, Math.PI, 0);
            low.scale.setScalar(scale);
            low.position.set(
                -center.x * scale,
                -center.y * scale,
                -bounds.min.z * scale
            );
            lod.addLevel(low, building.low)

            // Hysteresis agar tidak berkedip di batas jarak.
            lod.levels[1].distance = building.low - hysteresis / 2;
        },
        undefined,
        (error) => console.error(`Gagal memuat bangunan ${url}:`, error)
    )
    
    return lod
}
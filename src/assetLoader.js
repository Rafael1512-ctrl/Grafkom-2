import * as THREE from "three";

// LoadingManager bersama: melacak progres SEMUA asset (texture + GLTF)
// agar loading screen bisa menampilkan progres terpusat.
export const loadingManager = new THREE.LoadingManager();

// Daftar texture yang di-preload sebelum game dimulai.
// Path tetap sama seperti pemanggilan lama.
const TEXTURE_URLS = ["/textures/road.jpg"];

// Cache: url -> THREE.Texture. Texture dibuat sekali saja; gambar terisi
// otomatis begitu selesai dimuat ( perilaku sama seperti TextureLoader.load
// yang dipanggil langsung), sehingga komponen bisa memakainya kapan pun.
const textureCache = new Map();

const loader = new THREE.TextureLoader(loadingManager);

function loadTexture(url) {
    const texture = loader.load(url, undefined, undefined, () => {
        console.warn(`Gagal memuat texture: ${url}`);
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    textureCache.set(url, texture);
    return texture;
}

// Preload semua texture sekaligus; selesaikan Promise ini sebelum
// mengizinkan pemain memulai permainan.
export function preloadTextures() {
    const promises = TEXTURE_URLS.map(
        (url) =>
            new Promise((resolve) => {
                loader.load(url, resolve, undefined, () => resolve());
            })
    );
    return Promise.all(promises);
}

// Ambil texture dari cache; buat (dan mulai muat) jika belum ada.
// Selalu mengembalikan objek texture yang sama untuk url yang sama,
// sehingga tidak ada texture dimuat ulang.
export function getTexture(url) {
    if (!textureCache.has(url)) {
        loadTexture(url);
    }
    return textureCache.get(url);
}
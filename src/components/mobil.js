import * as THREE from "three";

export const grup_mobil = new THREE.Group();

const badan = new THREE.BoxGeometry(12, 3, 6);
const mat_badan = new THREE.MeshLambertMaterial({ color: Math.floor(Math.random() * 0xffffff) });
const body = new THREE.Mesh(badan, mat_badan);
body.position.y = 2.5;
grup_mobil.add(body);

const kabin = new THREE.BoxGeometry(6.5, 2.5, 5);
const mat_kabin = new THREE.MeshLambertMaterial({ color: 0xffffff });
const cabin = new THREE.Mesh(kabin, mat_kabin);
cabin.position.set(-1, 5.2, 0);
grup_mobil.add(cabin);

const roda = new THREE.BoxGeometry(2.4, 2.4, 6.6);
const mat_roda = new THREE.MeshLambertMaterial({ color: 0x333333 });

const roda_depan = new THREE.Mesh(roda, mat_roda);
roda_depan.position.set(3.5, 1.2, 0);
grup_mobil.add(roda_depan);

const roda_belakang = new THREE.Mesh(roda, mat_roda);
roda_belakang.position.set(-3.5, 1.2, 0);
grup_mobil.add(roda_belakang);
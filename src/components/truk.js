import * as THREE from "three";

const cargoGeometry = new THREE.BoxGeometry(17, 10, 9);
const cabinGeometry = new THREE.BoxGeometry(8, 8, 9);
const chassisGeometry = new THREE.BoxGeometry(26, 2, 7);
const wheelGeometry = new THREE.BoxGeometry(3.5, 3.5, 2.4);
const cargoMaterial = new THREE.MeshLambertMaterial({ color: 0x8799bc });
const cabinMaterial = new THREE.MeshLambertMaterial({ color: 0x991b1b });
const chassisMaterial = new THREE.MeshLambertMaterial({ color: 0x333333 });
const wheelMaterial = new THREE.MeshLambertMaterial({ color: 0x111111 });

export function buattruk() {
    const truck = new THREE.Group();

    const cargo = new THREE.Mesh(cargoGeometry, cargoMaterial);
    cargo.position.set(-2.5, 9, 0);
    truck.add(cargo);

    const cabin = new THREE.Mesh(cabinGeometry, cabinMaterial);
    cabin.position.set(10, 8, 0);
    truck.add(cabin);

    const chassis = new THREE.Mesh(chassisGeometry, chassisMaterial);
    chassis.position.set(3.5, 3.2, 0);
    truck.add(chassis);

    for (const x of [-8, 9]) {
        for (const z of [-4, 4]) {
            const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
            wheel.position.set(x, 2, z);
            truck.add(wheel);
        }
    }

    return truck;
}

export const grup_truk = buattruk();

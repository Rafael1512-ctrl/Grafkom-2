import * as THREE from "three";

const bodyGeometry = new THREE.BoxGeometry(12, 3, 6);
const cabinGeometry = new THREE.BoxGeometry(6.5, 2.5, 5);
const wheelGeometry = new THREE.BoxGeometry(2.4, 2.4, 6.6);
const cabinMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
const wheelMaterial = new THREE.MeshLambertMaterial({ color: 0x333333 });

export function buatMobil() {
    const car = new THREE.Group();
    const bodyColor = new THREE.Color().setHSL(Math.random(), 0.75, 0.5);
    const body = new THREE.Mesh(
        bodyGeometry,
        new THREE.MeshLambertMaterial({ color: bodyColor })
    );
    body.position.y = 2.5;
    car.add(body);

    const cabin = new THREE.Mesh(cabinGeometry, cabinMaterial);
    cabin.position.set(-1, 5.2, 0);
    car.add(cabin);

    const frontWheels = new THREE.Mesh(wheelGeometry, wheelMaterial);
    frontWheels.position.set(3.5, 1.2, 0);
    car.add(frontWheels);

    const rearWheels = new THREE.Mesh(wheelGeometry, wheelMaterial);
    rearWheels.position.set(-3.5, 1.2, 0);
    car.add(rearWheels);

    return car;
}

export const grup_mobil = buatMobil();
import * as THREE from "three"
import { player } from "./components/ayam.js";
import { grup_mobil } from "./components/mobil.js";
import { Pohon } from "./components/pohon.js";
import { Rumput } from "./components/rumput.js";
import { jalan } from "./components/jalan.js";
import { Kamera } from "./components/kamera.js";
import { tileSize } from "./constants.js";


const scene = new THREE.Scene()

const camera = Kamera()
scene.add(camera)

const renderer = new THREE.WebGLRenderer()
renderer.setSize(window.innerWidth,window.innerHeight)
document.body.appendChild(renderer.domElement)

scene.add(new THREE.AmbientLight(0xffffff, 0.6));

const light = new THREE.DirectionalLight(0xffffff, 0.8);
light.position.set(10, 20, 15);
scene.add(light);

scene.add(player);
scene.add(jalan(1));
scene.add(grup_mobil);
scene.add(Rumput(-1));

const pohon = Pohon(0, 15); // tileIndex, tinggi
scene.add(pohon);

player.position.x = -15
grup_mobil.position.set(30, tileSize, 0)
grup_mobil.scale.set(2.5, 2.5, 2.5)
grup_mobil.rotation.x = Math.PI / 2
pohon.position.y = -10;


//USER
window.addEventListener("resize",function(){
    var width = window.innerWidth
    var height = window.innerHeight
    renderer.setSize(width,height)
    camera.aspect = width/height
    camera.updateProjectionMatrix()
})

//USER
function animate(){
    requestAnimationFrame(animate)
    // player.rotation.y +=0.01
    // grup_mobil.rotation.y +=0.01
    // pohon.rotation.y +=0.01
    renderer.render(scene,camera)
}

animate()
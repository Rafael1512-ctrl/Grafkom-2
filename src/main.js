import * as THREE from "three"
import { player } from "./components/ayam.js";
import { grup_mobil } from "./components/mobil.js";
import { Pohon } from "./components/pohon.js";
import { Grass } from "./components/rumput.js";


const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth/window.innerHeight,
    0.1,
    1000
)
camera.position.z = 60
const renderer = new THREE.WebGLRenderer()
renderer.setSize(window.innerWidth,window.innerHeight)
document.body.appendChild(renderer.domElement)

scene.add(new THREE.AmbientLight(0xffffff, 0.6));

const light = new THREE.DirectionalLight(0xffffff, 0.8);
light.position.set(10, 20, 15);
scene.add(light);

scene.add(player);
scene.add(grup_mobil);
scene.add(Grass(-1));

const pohon = Pohon(0, 15); // tileIndex, tinggi
scene.add(pohon);

player.position.x = -15
grup_mobil.position.x = 15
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
    player.rotation.y +=0.01
    grup_mobil.rotation.y +=0.01
    pohon.rotation.y +=0.01
    renderer.render(scene,camera)
}

animate()
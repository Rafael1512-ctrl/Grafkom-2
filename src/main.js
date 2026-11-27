import * as THREE from "three"


const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth/window.innerHeight,
    0.1,
    200
)
camera.position.z = 3
const renderer = new THREE.WebGLRenderer()
renderer.setSize(window.innerWidth,window.innerHeight)
document.body.appendChild(renderer.domElement)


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
    tetrahedron.rotation.y +=0.01
    renderer.render(scene,camera)
}

animate()
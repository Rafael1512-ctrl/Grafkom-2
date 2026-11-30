import * as THREE from "three";
import { Grass } from "./Grass";
import { Rumput } from "./rumput";
import { Pohon } from "./pohon";

// export const metadata = [
//     {
//         // type: "hutan",
//         // pohon2:[
//         //     {titleIndex:-3, height: 50},
//         //     {titleIndex:2, height:30},
//         //     {titleIndex:5, height : 50},
//         // ],
//     },
// ]
export const metadata = [
    {
        type: "car",
        direction:false,
        speed:1,
        vihicles: [{ initialTitleIndex: 2, color:0xff0000}]
    },
]
export const map = new THREE.Group();

export function initializeMap() {
    const grass = Grass(0);
    map.add(grass);
}

export function tambahBaris(){
    metadata.forEach((rowData,index) =>{
        const rowIndex = index+1
        if(rowData.type === "forest"){
            const row = Rumput(rowIndex)

            rowData.trees.forEach(({titleIndex,height})=>{
                const tree = Pohon(titleIndex,height);
                row.add(tree)
            })

            map.add(row)
        }

        if (rowData.type === "car"){
            const row = Road(rowIndex)

            rowData.vihicles.forEach((vihicles) =>{
                const car = Car(
                    vihicle.initialTitleIndex,
                    rowData.direction,
                    vihicle.color
                )
                row.add(car)
            })
            map.add(row)
        }
    })
}
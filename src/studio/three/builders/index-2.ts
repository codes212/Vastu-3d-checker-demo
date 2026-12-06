import type { ObjectSize } from '@/studio/model/types'
import type { AssetDef } from '@/studio/assets/types'
import type { Builder } from '@/studio/three/builders/helpers'

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { defaultMaterials } from '@/studio/assets/catalog'
import {
    buildAquarium,
    buildBowl,
    buildChime,
    buildClock,
    buildColumn,
    buildCrystal,
    buildCurtain,
    buildFountain,
    buildGroundPatch,
    buildLamp,
    buildMirror,
    buildPainting,
    buildPlant,
    buildPlaque,
    buildPool,
    buildPyramid,
    buildRug,
    buildStairs,
    buildStatue,
    buildStrip,
    buildTank,
    buildTree,
    buildUrli,
    buildVase
} from '@/studio/three/builders/decor'
import {
    buildAppliance,
    buildBath,
    buildBed,
    buildBench,
    buildCabinet,
    buildCar,
    buildChair,
    buildCounter,
    buildDiningSet,
    buildMandir,
    buildSofa,
    buildTable,
    buildWardrobe,
    buildWorkstation
} from '@/studio/three/builders/furniture'
import { box, group } from '@/studio/three/builders/helpers'
import { mat } from '@/studio/three/materials3d'

const REGISTRY: Record<string, Builder> = {
    bed: buildBed,
    wardrobe: buildWardrobe,
    sofa: buildSofa,
    table: buildTable,
    'dining-set': buildDiningSet,
    chair: buildChair,
    cabinet: buildCabinet,
    counter: buildCounter,
    appliance: buildAppliance,
    bath: buildBath,
    workstation: buildWorkstation,
    bench: buildBench,
    car: buildCar,
    mandir: buildMandir,
    painting: buildPainting,
    statue: buildStatue,
    plaque: buildPlaque,
    pyramid: buildPyramid,
    strip: buildStrip,
    mirror: buildMirror,
    crystal: buildCrystal,
    chime: buildChime,
    fountain: buildFountain,
    urli: buildUrli,
    plant: buildPlant,
    bowl: buildBowl,
    lamp: buildLamp,
    curtain: buildCurtain,
    rug: buildRug,
    clock: buildClock,
    aquarium: buildAquarium,
    vase: buildVase,
    tree: buildTree,
    'ground-patch': buildGroundPatch,
    pool: buildPool,
    tank: buildTank,
    column: buildColumn,
    stairs: buildStairs
}

/** A clearly labelled temporary placeholder for assets without a model yet. */
const placeholder: Builder = params => {
    const g = group(box(params.w, params.h, params.d, mat('#c9b9a0', 0.8), 0, 0, 0, 0.01))
    g.userData.placeholder = true
    return g
}

export const hasProceduralModel = (asset: AssetDef): boolean => Boolean(REGISTRY[asset.builder])

export const buildAssetModel = (asset: AssetDef, size: ObjectSize, materials: Record<string, string>): THREE.Group => {
    const builder = REGISTRY[asset.builder] ?? placeholder
    const params = {
        w: Math.max(0.005, size.w / 1000),
        d: Math.max(0.002, size.d / 1000),
        h: Math.max(0.002, size.h / 1000),
        materials,
        variant: asset.variant,
        slots: defaultMaterials(asset)
    }

    let model: THREE.Group

    try {
        model = builder(params)
    }
    catch (error) {
        console.error(`Could not build the 3D model for ${asset.name}`, error)
        model = placeholder(params)
    }

    model.userData.assetId = asset.id

    return model
}

export const disposeModel = (object: THREE.Object3D): void => {
    object.traverse(child => {
        const meshChild = child as THREE.Mesh
        if (meshChild.isMesh && meshChild.geometry) meshChild.geometry.dispose()
    })
}

const gltfCache = new Map<string, Promise<THREE.Group>>()

/** Loads a GLB or glTF model for an asset that defines model.url, scaled to the object size. */
export const loadGltfModel = (url: string, size: ObjectSize): Promise<THREE.Group> => {
    if (!gltfCache.has(url)) {
        const loader = new GLTFLoader()
        gltfCache.set(url, new Promise((resolve, reject) => {
            loader.load(url, gltf => resolve(gltf.scene), undefined, reject)
        }))
    }

    return gltfCache.get(url)!.then(scene => {
        const clone = scene.clone(true)
        const bounds = new THREE.Box3().setFromObject(clone)
        const current = bounds.getSize(new THREE.Vector3())
        const target = new THREE.Vector3(size.w / 1000, size.h / 1000, size.d / 1000)
        clone.scale.set(target.x / (current.x || 1), target.y / (current.y || 1), target.z / (current.z || 1))
        const scaled = new THREE.Box3().setFromObject(clone)
        const centre = scaled.getCenter(new THREE.Vector3())
        clone.position.set(-centre.x, -scaled.min.y, -centre.z)
        const wrapper = new THREE.Group()
        wrapper.add(clone)
        clone.traverse(child => {
            const meshChild = child as THREE.Mesh
            if (meshChild.isMesh) {
                meshChild.castShadow = true
                meshChild.receiveShadow = true
            }
        })
        return wrapper
    })
}

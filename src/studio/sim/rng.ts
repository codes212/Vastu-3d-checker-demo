export type Rng = () => number

export const createRng = (seed: number): Rng => {
    let a = seed >>> 0
    return () => {
        a |= 0
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

export const range = (rng: Rng, min: number, max: number): number => min + (max - min) * rng()

export const int = (rng: Rng, min: number, max: number): number => Math.floor(range(rng, min, max + 1))

export const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length) % items.length]

export const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
    const result = [...items]
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        const temp = result[i]
        result[i] = result[j]
        result[j] = temp
    }
    return result
}

export const newSeed = (): number => Math.floor(Math.random() * 900000) + 100000

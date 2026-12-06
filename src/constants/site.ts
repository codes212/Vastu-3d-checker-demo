import type { SiteConfig } from '@/types'
import { getOrigin } from '@/lib/window'

export const siteConfig: SiteConfig = {
    name: 'Vastu Interactive Studio',
    description: 'Draw or upload floor plans, furnish them, walk through them in 3D, overlay Vastu zones and the Vastu Purusha Mandala, detect doshas and test corrections in an interactive simulator.',
    placeholder: 'Preparing the design workspace',
    url: getOrigin()
}

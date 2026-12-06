import type { FC, ReactNode } from 'react'

import dynamic from 'next/dynamic'
import { Seo } from '@/components/generals/seo'
import { siteConfig } from '@/constants/site'

const StudioApp = dynamic(() => import('@/studio/StudioApp'), {
    ssr: false,
    loading: () => (
        <div className='flex h-dvh flex-col items-center justify-center gap-3 bg-[#1c1b19] text-[#efe6d4]'>
            <svg viewBox='0 0 24 24' className='size-10 animate-pulse' aria-hidden='true'>
                <rect x='3' y='3' width='18' height='18' fill='none' stroke='#e0a043' strokeWidth='1.4' />
                <rect x='9' y='9' width='6' height='6' fill='#e0a043' />
                <path d='M3 9h18M3 15h18M9 3v18M15 3v18' stroke='#e0a043' strokeWidth='0.7' opacity='0.6' />
            </svg>
            <p className='font-heading text-[18px] font-semibold'>{siteConfig.name}</p>
            <p className='text-[12px] text-[#a8a093]'>{siteConfig.placeholder}</p>
        </div>
    )
})

const Home: FC = (): ReactNode => {
    return (
        <>
            <Seo />
            <StudioApp />
        </>
    )
}

export default Home

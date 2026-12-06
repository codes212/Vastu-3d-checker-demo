import type { ReactNode } from 'react'

import { Html, Head, Main, NextScript } from 'next/document'
import { themeBootScript } from '@/lib/theme'

const Document = (): ReactNode => (
    <Html lang='en' data-theme='light'>
        <Head>
            <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        </Head>
        <body>
            <Main />
            <NextScript />
        </body>
    </Html>
)

export default Document

export type FontKind = 'display' | 'body' | 'mono' | 'script'

export type FontFaceSpec = {
  family: string
  label: string
  kind: FontKind
  load: () => Promise<unknown>
}

const all = (loaders: Array<() => Promise<unknown>>) => () => Promise.all(loaders.map((load) => load()))

export const FONT_LIBRARY: FontFaceSpec[] = [
  {
    family: 'Unbounded',
    label: 'Unbounded',
    kind: 'display',
    load: all([
      () => import('@fontsource/unbounded/cyrillic-500.css'),
      () => import('@fontsource/unbounded/latin-500.css'),
      () => import('@fontsource/unbounded/cyrillic-700.css'),
      () => import('@fontsource/unbounded/latin-700.css'),
    ]),
  },
  {
    family: 'Russo One',
    label: 'Russo One',
    kind: 'display',
    load: all([
      () => import('@fontsource/russo-one/cyrillic-400.css'),
      () => import('@fontsource/russo-one/latin-400.css'),
    ]),
  },
  {
    family: 'Oswald',
    label: 'Oswald',
    kind: 'display',
    load: all([
      () => import('@fontsource/oswald/cyrillic-500.css'),
      () => import('@fontsource/oswald/latin-500.css'),
      () => import('@fontsource/oswald/cyrillic-700.css'),
      () => import('@fontsource/oswald/latin-700.css'),
    ]),
  },
  {
    family: 'Yeseva One',
    label: 'Yeseva One',
    kind: 'display',
    load: all([
      () => import('@fontsource/yeseva-one/cyrillic-400.css'),
      () => import('@fontsource/yeseva-one/latin-400.css'),
    ]),
  },
  {
    family: 'Playfair Display',
    label: 'Playfair Display',
    kind: 'display',
    load: all([
      () => import('@fontsource/playfair-display/cyrillic-700.css'),
      () => import('@fontsource/playfair-display/latin-700.css'),
    ]),
  },
  {
    family: 'Cormorant Garamond',
    label: 'Cormorant Garamond',
    kind: 'display',
    load: all([
      () => import('@fontsource/cormorant-garamond/cyrillic-500.css'),
      () => import('@fontsource/cormorant-garamond/latin-500.css'),
      () => import('@fontsource/cormorant-garamond/cyrillic-600-italic.css'),
      () => import('@fontsource/cormorant-garamond/latin-600-italic.css'),
    ]),
  },
  {
    family: 'Poiret One',
    label: 'Poiret One',
    kind: 'display',
    load: all([
      () => import('@fontsource/poiret-one/cyrillic-400.css'),
      () => import('@fontsource/poiret-one/latin-400.css'),
    ]),
  },
  {
    family: 'Philosopher',
    label: 'Philosopher',
    kind: 'display',
    load: all([
      () => import('@fontsource/philosopher/cyrillic-700.css'),
      () => import('@fontsource/philosopher/latin-700.css'),
    ]),
  },
  {
    family: 'Manrope',
    label: 'Manrope',
    kind: 'body',
    load: all([
      () => import('@fontsource/manrope/cyrillic-400.css'),
      () => import('@fontsource/manrope/latin-400.css'),
      () => import('@fontsource/manrope/cyrillic-700.css'),
      () => import('@fontsource/manrope/latin-700.css'),
    ]),
  },
  {
    family: 'Literata',
    label: 'Literata',
    kind: 'body',
    load: all([
      () => import('@fontsource/literata/cyrillic-400.css'),
      () => import('@fontsource/literata/latin-400.css'),
      () => import('@fontsource/literata/cyrillic-700.css'),
      () => import('@fontsource/literata/latin-700.css'),
    ]),
  },
  {
    family: 'PT Serif',
    label: 'PT Serif',
    kind: 'body',
    load: all([
      () => import('@fontsource/pt-serif/cyrillic-400.css'),
      () => import('@fontsource/pt-serif/latin-400.css'),
      () => import('@fontsource/pt-serif/cyrillic-700.css'),
      () => import('@fontsource/pt-serif/latin-700.css'),
    ]),
  },
  {
    family: 'IBM Plex Sans',
    label: 'IBM Plex Sans',
    kind: 'body',
    load: all([
      () => import('@fontsource/ibm-plex-sans/cyrillic-400.css'),
      () => import('@fontsource/ibm-plex-sans/latin-400.css'),
      () => import('@fontsource/ibm-plex-sans/cyrillic-600.css'),
      () => import('@fontsource/ibm-plex-sans/latin-600.css'),
    ]),
  },
  {
    family: 'Nunito',
    label: 'Nunito',
    kind: 'body',
    load: all([
      () => import('@fontsource/nunito/cyrillic-400.css'),
      () => import('@fontsource/nunito/latin-400.css'),
      () => import('@fontsource/nunito/cyrillic-700.css'),
      () => import('@fontsource/nunito/latin-700.css'),
    ]),
  },
  {
    family: 'Montserrat',
    label: 'Montserrat',
    kind: 'body',
    load: all([
      () => import('@fontsource/montserrat/cyrillic-500.css'),
      () => import('@fontsource/montserrat/latin-500.css'),
      () => import('@fontsource/montserrat/cyrillic-700.css'),
      () => import('@fontsource/montserrat/latin-700.css'),
    ]),
  },
  {
    family: 'Exo 2',
    label: 'Exo 2',
    kind: 'display',
    load: all([
      () => import('@fontsource/exo-2/cyrillic-500.css'),
      () => import('@fontsource/exo-2/latin-500.css'),
      () => import('@fontsource/exo-2/cyrillic-700.css'),
      () => import('@fontsource/exo-2/latin-700.css'),
    ]),
  },
  {
    family: 'Comfortaa',
    label: 'Comfortaa',
    kind: 'display',
    load: all([
      () => import('@fontsource/comfortaa/cyrillic-500.css'),
      () => import('@fontsource/comfortaa/latin-500.css'),
      () => import('@fontsource/comfortaa/cyrillic-700.css'),
      () => import('@fontsource/comfortaa/latin-700.css'),
    ]),
  },
  {
    family: 'JetBrains Mono',
    label: 'JetBrains Mono',
    kind: 'mono',
    load: all([
      () => import('@fontsource/jetbrains-mono/cyrillic-400.css'),
      () => import('@fontsource/jetbrains-mono/latin-400.css'),
      () => import('@fontsource/jetbrains-mono/cyrillic-500.css'),
      () => import('@fontsource/jetbrains-mono/latin-500.css'),
    ]),
  },
  {
    family: 'IBM Plex Mono',
    label: 'IBM Plex Mono',
    kind: 'mono',
    load: all([
      () => import('@fontsource/ibm-plex-mono/cyrillic-400.css'),
      () => import('@fontsource/ibm-plex-mono/latin-400.css'),
    ]),
  },
  {
    family: 'Marck Script',
    label: 'Marck Script',
    kind: 'script',
    load: all([
      () => import('@fontsource/marck-script/cyrillic-400.css'),
      () => import('@fontsource/marck-script/latin-400.css'),
    ]),
  },
  {
    family: 'Caveat',
    label: 'Caveat',
    kind: 'script',
    load: all([
      () => import('@fontsource/caveat/cyrillic-500.css'),
      () => import('@fontsource/caveat/latin-500.css'),
      () => import('@fontsource/caveat/cyrillic-700.css'),
      () => import('@fontsource/caveat/latin-700.css'),
    ]),
  },
]

const pending = new Map<string, Promise<void>>()

export const ensureFont = async (family: string): Promise<void> => {
  if (!pending.has(family)) {
    const known = FONT_LIBRARY.find((font) => font.family === family)
    pending.set(
      family,
      (async () => {
        if (known) await known.load()
        if (typeof document === 'undefined') return
        await document.fonts.load(`16px "${family}"`)
        await document.fonts.load(`700 16px "${family}"`)
      })(),
    )
  }
  await pending.get(family)
}

export const ensureFonts = async (families: string[]): Promise<void> => {
  await Promise.all([...new Set(families)].map((family) => ensureFont(family)))
}

import { useLocale } from '@/i18n/locale'
import type { ThemeId } from '@/types/reel'

export const TEMPLATE_EN: Record<string, { name: string; blurb: string; kicker: string }> = {
  'editorial-masthead': { name: 'Masthead', blurb: 'Magazine cover: a large headline, a column, and a red accent.', kicker: 'ISSUE' },
  'editorial-quote': { name: 'Issue quote', blurb: 'A quiet quote in the center, like a magazine column.', kicker: 'COLUMN' },
  'brutal-stamp': { name: 'Stamp', blurb: 'A yellow poster with a stamp and a heavy headline.', kicker: 'RAW' },
  'brutal-split': { name: 'Split', blurb: 'Black on top, light below, the headline cut in half.', kicker: 'BLOCK' },
  'swiss-index': { name: 'Index', blurb: 'A grid and a huge number, with the text in a column.', kicker: '01' },
  'swiss-modular': { name: 'Module', blurb: 'Tight modules, like a Swiss poster.', kicker: 'GRID' },
  'minimal-center': { name: 'Quiet', blurb: 'An almost empty page and one line in the center.', kicker: 'NOTE' },
  'minimal-baseline': { name: 'Baseline', blurb: 'One line and a short text along the bottom edge.', kicker: 'FIELD' },
  'luxury-frame': { name: 'Double frame', blurb: 'A thin frame, lots of air, and a calm typeface.', kicker: 'ATELIER' },
  'luxury-spine': { name: 'Spine', blurb: 'A narrow color band on the side, like a book spine.', kicker: 'CHAPTER' },
  'fashion-crop': { name: 'Crop', blurb: 'A large photo on top and a short look caption.', kicker: 'LOOK' },
  'fashion-rail': { name: 'Margins', blurb: 'Wide margins, the text pressed to the edge of the frame.', kicker: 'ISSUE' },
  'y2k-blob': { name: 'Bubble', blurb: 'Early-2000s gloss: a blob, an outline, and an acid accent.', kicker: 'ONLINE' },
  'y2k-window': { name: 'Window', blurb: 'A sticker window and a shiny headline.', kicker: 'SYS' },
  'scrap-tape': { name: 'Tape', blurb: 'A notebook page, tape, and a slightly lively headline.', kicker: 'DIARY' },
  'scrap-notes': { name: 'Notebook', blurb: 'Notes and stickers, like a diary page.', kicker: 'NOTE' },
  'retro-poster': { name: 'Poster', blurb: 'A letterpress poster: bands and dense type.', kicker: 'TONIGHT' },
  'retro-stripe': { name: 'Stripes', blurb: 'Color bands and a headline like a playbill.', kicker: 'RETRO' },
  'max-stack': { name: 'Stack', blurb: 'Lots of color and layers, nothing is hidden.', kicker: 'MORE' },
  'max-diagonal': { name: 'Diagonal', blurb: 'Diagonal plates and a loud headline.', kicker: 'LOUD' },
  'business-agenda': { name: 'Agenda', blurb: 'A business card: a point, a headline, a short text.', kicker: 'BRIEF' },
  'business-stat': { name: 'Figure', blurb: 'The accent sits on a number or one fact.', kicker: 'FOCUS' },
  'type-monument': { name: 'Monument', blurb: 'Huge letters covering almost the whole slide.', kicker: 'TYPE' },
  'type-outline': { name: 'Outline', blurb: 'An outline headline and very little else.', kicker: 'GLYPH' },
  'collage-frames': { name: 'Three frames', blurb: 'Several frames, like a cut-out collage.', kicker: 'CUT' },
  'collage-offset': { name: 'Offset', blurb: 'Shifted frames and a caption on the side.', kicker: 'LAYER' },
  'neon-grid': { name: 'Grid', blurb: 'A dark grid and a neon line.', kicker: 'SIGNAL' },
  'neon-label': { name: 'Label', blurb: 'A black background and a bright label.', kicker: 'LIVE' },
  'dark-bar': { name: 'Bar', blurb: 'A dark frame with a bright bar.', kicker: 'NIGHT' },
  'dark-chapter': { name: 'Chapter', blurb: 'A night chapter: large italics and a thin line.', kicker: 'VOL. 01' },
  'kids-caramel': { name: 'Caramel', blurb: 'A soft kids card: a framed photo, a star, and large type.', kicker: 'HELLO' },
  'vintage-card': { name: 'Postcard', blurb: 'A warm card: paper background, a framed photo, and a handwritten line.', kicker: 'FOR YOU' },
  'style-silhouette': { name: 'Silhouette', blurb: 'A black frame, a tall photo, and a thin caption below.', kicker: 'LOOK' },
  'minimal-field': { name: 'Field', blurb: 'A white field, a small photo, and one calm line.', kicker: '01' },
  'vintage-paper': { name: 'Newsprint', blurb: 'A newspaper sheet: a rule, a column, and a photo like a note.', kicker: 'ISSUE' },
  'kids-cartoon': { name: 'Cartoon', blurb: 'A bright cartoon: blue background, a yellow plate, and a round photo.', kicker: 'WOW' },
  'style-velvet': { name: 'Velvet', blurb: 'Dark velvet, a gold frame, and an italic headline.', kicker: 'NIGHT' },
  'minimal-card': { name: 'Card', blurb: 'A white card on gray, a number, and a tidy column.', kicker: '00' },
  'vintage-film': { name: 'Film frame', blurb: 'A film frame: dark edges, a centered photo, and a caption below.', kicker: 'FRAME' },
  'style-pastel': { name: 'Pastel', blurb: 'Dusty rose, a round photo, and a quiet centered headline.', kicker: 'SOFT' },
  'side-ink-left': { name: 'Video left', blurb: 'A vertical video on the left edge and a text column on the right.', kicker: 'UP' },
  'side-ink-right': { name: 'Video right', blurb: 'A vertical video on the right edge and a text column on the left.', kicker: 'UP' },
  'side-paper-left': { name: 'Frame left', blurb: 'A light slide: vertical video on the left and text on the right.', kicker: 'UP' },
  'side-paper-right': { name: 'Frame right', blurb: 'A light slide: vertical video on the right and text on the left.', kicker: 'UP' },
}

export const EFFECT_EN: Record<string, string> = {
  grid: 'Grid',
  dots: 'Dots',
  tape: 'Tape',
  grain: 'Grain',
  noise: 'Noise',
  paper: 'Paper',
  vintage: 'Vintage',
  film: 'Film',
  blur: 'Blur',
  gradient: 'Gradient',
  glow: 'Glow',
  shadow: 'Shadow',
  halftone: 'Halftone',
  chrome: 'Chrome',
  glass: 'Glass',
  border: 'Frame',
  collage: 'Collage',
}

export const STICKER_EN: Record<string, string> = {
  star: 'Star',
  burst: 'Burst',
  spark: 'Spark',
  heart: 'Heart',
  arrow: 'Arrow',
  bolt: 'Bolt',
  ring: 'Ring',
  flower: 'Flower',
  check: 'Check',
  drop: 'Drop',
  tape: 'Tape',
  cross: 'Cross',
}

export const FORMAT_EN: Record<string, string> = {
  'ig-portrait': 'Carousel 4:5',
  'ig-square': 'Square',
  'ig-story': 'Story',
  'reels-cover': 'Reels cover',
  'vertical': 'Vertical',
  custom: 'Custom size',
}

export const FORMAT_HINT_EN: Record<string, string> = {
  custom: 'from 320 to 2160',
}

export const SUBTITLE_EN: Record<string, string> = {
  'lower-classic': 'Lower line',
  'karaoke-pop': 'Karaoke',
  'center-block': 'Plate',
  'outline-poster': 'Poster',
  'editorial-serif': 'Magazine',
  'brutal-stamp': 'Stamp',
  'neon-glow': 'Neon',
  'soft-pill': 'Soft line',
  'mono-type': 'Typewriter',
  magazine: 'Strip',
  'single-word': 'One word',
  'stack-bars': 'Bars',
}

export const LOOK_EN: Record<string, { name: string; note: string }> = {
  karaoke: { name: 'Karaoke', note: 'Large words and short inserts' },
  classic: { name: 'Line', note: 'A quiet lower line without inserts' },
  plate: { name: 'Plate', note: 'Text on a light plate in the center' },
  poster: { name: 'Poster', note: 'A large headline and a graphic insert' },
}

export const GRADE_EN: Record<string, string> = {
  off: 'No grade',
}

export const INSERT_EN: Record<ThemeId, string> = {
  business: 'Business',
  work: 'Work',
  city: 'City',
  tech: 'Tech',
  nature: 'Nature',
  travel: 'Road',
  study: 'Study',
  creative: 'Frame',
  daily: 'Day',
  abstract: 'Meaning',
  money: 'Money',
  food: 'Food',
  heart: 'Warmth',
  sport: 'Motion',
  question: 'Question',
  alert: 'Important',
  clock: 'Time',
  home: 'Home',
  music: 'Rhythm',
  health: 'Care',
  shop: 'Purchase',
  laugh: 'Joke',
}

export const useTemplateFace = () => {
  const locale = useLocale()
  return <T extends { id: string; name: string; blurb: string; kicker: string }>(template: T): T => {
    if (locale !== 'en') return template
    const extra = TEMPLATE_EN[template.id]
    if (!extra) return template
    return { ...template, name: extra.name, blurb: extra.blurb, kicker: extra.kicker }
  }
}

export const ANGLE_EN = {
  hook: 'Hook',
  steps: 'Steps',
  list: 'List',
  story: 'Story',
} as const

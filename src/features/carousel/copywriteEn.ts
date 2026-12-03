import type { CopyAngle } from '@/features/carousel/copywrite'

const tidy = (value: string): string => value.replace(/\s+/g, ' ').trim()

const hash = (value: string): number => [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0)

const wordsOf = (keywords: string, topic: string): [string, string, string] => {
  const listed = keywords
    .split(/[,;|\n]/)
    .map((part) => tidy(part))
    .filter((part) => part.length > 1)
  const fromTopic = tidy(topic)
    .split(' ')
    .filter((word) => word.length > 3)
  const pool = [...listed, ...fromTopic, 'point', 'mistake', 'step']
  const unique = [...new Set(pool.map((item) => item.toLocaleLowerCase('en-US')))]
  return [unique[0] ?? 'point', unique[1] ?? 'mistake', unique[2] ?? 'step']
}

export const writeCarouselEn = (topic: string, keywords: string, angle: CopyAngle): string => {
  const subject = tidy(topic) || 'your subject'
  const [first, second, third] = wordsOf(keywords, subject)
  const seed = hash(`${subject}:${angle}`)
  if (angle === 'steps') {
    return [
      `# How to approach “${subject}”`,
      `First decide which ${first} you need. Without that it is easy to start from someone else’s example.`,
      '---',
      `# Leave room for ${second}`,
      `Once ${first} is chosen, add ${second}. Then “${subject}” stops being a rush and becomes a clear job.`,
      '---',
      `# Check ${third}`,
      `See whether you have enough ${third}. If not, step back instead of adding another task.`,
      '---',
      `# Put it in order`,
      `First ${first}, then ${second}, and ${third} at the end. You can repeat that order tomorrow without new rules.`,
      '---',
      `# What to do today`,
      `Pick one ${first} and carry it through to ${third}. That is enough to move “${subject}” forward.`,
    ].join('\n\n')
  }
  if (angle === 'list') {
    return [
      `# What matters in “${subject}”`,
      `Keep three things together: ${first}, ${second}, and ${third}. Drop one and the text turns generic.`,
      '---',
      `# A short list`,
      `- ${first} shows where to start`,
      `- ${second} keeps the middle from drifting`,
      `- ${third} closes the subject instead of leaving it for later`,
      '---',
      `# What to cut`,
      `Cut anything that is not about ${first} or ${second}. “${subject}” reads better without extra promises in the frame.`,
      '---',
      `# How it sounds`,
      `> ${subject} is made of ${first}, ${second}, and ${third}.`,
      '---',
      `# Where to return`,
      `Next time, start with ${first}. Save ${third} for the last slide so there is something to end on.`,
    ].join('\n\n')
  }
  if (angle === 'story') {
    return [
      `# An ordinary morning with “${subject}”`,
      `At first it looked familiar. Then ${first} turned out to matter more than it seemed.`,
      '---',
      `# Where ${second} showed up`,
      `Then ${second} arrived. Because of it, “${subject}” stopped being background and became a moment worth repeating.`,
      '---',
      `# How it ended`,
      `${third} put a period on it. Now “${subject}” can be told as a whole, not as a fragment.`,
      '---',
      `# The line that stayed`,
      `> ${first} opens the conversation, and ${third} holds it to the end.`,
      '---',
      `# If you tell it again`,
      `Take your own example of “${subject}” and walk it through ${first}, ${second}, and ${third}. The story will be clear without extra notes.`,
    ].join('\n\n')
  }
  const titles = [`${subject}: where to start`, `${subject} in plain words`, `${first} changes “${subject}”`]
  const title = titles[seed % titles.length] ?? titles[0]!
  return [
    `# ${title}`,
    `Take away ${first} and “${subject}” is only a habit. That is why it is the place to start.`,
    '---',
    `# Why ${second} is here`,
    `${second} makes the subject visible right away, not at the end of the day. Without it, “${subject}” is easy to postpone.`,
    '---',
    `# Three supports`,
    `- ${first} sets the start`,
    `- ${second} holds attention`,
    `- ${third} finishes the thought`,
    '---',
    `# In one line`,
    `> “${subject}” works when ${first} is there and ${second} is enough.`,
    '---',
    `# What to keep`,
    `Next time start with ${first} and save ${third} for the ending. Then “${subject}” reads as a story, not a pile of words.`,
  ].join('\n\n')
}

export const localReelEn = (topic: string, keywords: string) => {
  const subject = tidy(topic) || 'this reel'
  const words = keywords
    .split(/[,;|\n]/)
    .map((part) => tidy(part))
    .filter((part) => part.length > 1)
  const first = words[0] || 'the first step'
  const second = words[1] || 'a pause'
  return {
    hook: `${subject}: start with ${first}`,
    lines: [
      `${subject} gets clearer when ${first} is named right away.`,
      `Then keep ${second}, or the thought falls apart in the middle.`,
      `End on one line someone can repeat in their own words.`,
    ],
    endLine: `Take this: ${first}, then ${second}.`,
    source: 'device' as const,
  }
}

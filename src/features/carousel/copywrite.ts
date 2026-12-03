export type CopyAngle = 'hook' | 'steps' | 'list' | 'story'

export const COPY_ANGLES: CopyAngle[] = ['hook', 'steps', 'list', 'story']

const tidy = (value: string): string => value.replace(/\s+/g, ' ').trim()

const hash = (value: string): number => [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0)

export const keywordList = (keywords: string, topic: string): [string, string, string] => {
  const listed = keywords
    .split(/[,;|\n]/)
    .map((part) => tidy(part))
    .filter((part) => part.length > 1)
  const fromTopic = tidy(topic)
    .split(' ')
    .filter((word) => word.length > 3)
  const pool = [...listed, ...fromTopic, 'смысл', 'ошибка', 'шаг']
  const unique = [...new Set(pool.map((item) => item.toLocaleLowerCase('ru-RU')))]
  return [unique[0] ?? 'смысл', unique[1] ?? 'ошибка', unique[2] ?? 'шаг']
}

const subjectOf = (topic: string): string => {
  const clean = tidy(topic)
  return clean || 'ваш материал'
}

export const writeCarousel = (topic: string, keywords: string, angle: CopyAngle): string => {
  const subject = subjectOf(topic)
  const [first, second, third] = keywordList(keywords, subject)
  const seed = hash(`${subject}:${angle}`)
  if (angle === 'steps') {
    return [
      `# ${subject}: четыре шага`,
      `## Начните с «${first}»`,
      `Дальше держите в кадре ${second} и ${third}. Без этого карусель снова станет набором общих фраз.`,
      '---',
      `# 01. Назовите ${first}`,
      `Одной фразой: что человек должен понять про «${subject}», ещё не листая дальше.`,
      '---',
      `# 02. Покажите ${second}`,
      `Конкретный пример лучше совета. Пусть ${second} будет видимым, а не спрятанным в середине абзаца.`,
      '---',
      `# 03. Уберите лишнее вокруг ${third}`,
      `Оставьте один следующий шаг. Если шагов пять, человек не сделает ни одного.`,
      '---',
      `# Сохраните порядок`,
      `${first} → ${second} → ${third}. К «${subject}» можно вернуться с этого листа.`,
    ].join('\n\n')
  }
  if (angle === 'list') {
    return [
      `# ${subject} без тумана`,
      `## ${first}, ${second}, ${third}`,
      `Три слова, из которых собирается весь смысл.`,
      '---',
      `# Что оставить`,
      `- ${first} — опора заголовка`,
      `- ${second} — доказательство, не украшение`,
      `- ${third} — действие в конце`,
      '---',
      `# Что убрать`,
      `Общие слова про «${subject}» не держат слайд. Если фразу можно поставить на любую тему, она здесь не нужна.`,
      '---',
      `# Формула листа`,
      `> Сначала ${first}. Потом ${second}. В финале ${third}.`,
      '---',
      `# Заберите себе`,
      `Откройте «${subject}» и проверьте, есть ли на обложке ${first}.`,
    ].join('\n\n')
  }
  if (angle === 'story') {
    return [
      `# Было так: «${subject}» не складывалось`,
      `## Пока не появилось слово «${first}»`,
      `Без него картинка красивая, а мысль пустая.`,
      '---',
      `# Поворот`,
      `${second} показало, где текст врёт. Не в длине, а в том, что зрителю не за что зацепиться.`,
      '---',
      `# Как стало`,
      `Обложка говорит про ${first}. Середина показывает ${second}. Финал просит сделать ${third}.`,
      '---',
      `# Одна фраза`,
      `> «${subject}» работает, когда ${first} видно сразу.`,
      '---',
      `# Повторите у себя`,
      `Возьмите свою тему и поставьте ${third} последним слайдом, не первым.`,
    ].join('\n\n')
  }
  const hooks = [
    `${subject}: то, что обычно прячут`,
    `${subject} за один проход`,
    `Коротко про ${subject}`,
  ]
  const title = hooks[seed % hooks.length] ?? hooks[0]!
  return [
    `# ${title}`,
    `## ${first}`,
    `Если убрать ${first}, от «${subject}» останется декорация.`,
    '---',
    `# Где теряется ${second}`,
    `Его ставят в конец, хотя именно ${second} объясняет, зачем смотреть дальше.`,
    '---',
    `# Три опоры`,
    `- ${first} на обложке`,
    `- ${second} в середине`,
    `- ${third} как последний шаг`,
    '---',
    `# Запомните`,
    `> ${first} важнее длинного объяснения про «${subject}».`,
    '---',
    `# Сохраните`,
    `Вернитесь к этому листу, когда снова будете собирать «${subject}» и упрётесь в ${third}.`,
  ].join('\n\n')
}

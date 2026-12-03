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
      `# Как подойти к теме «${subject}»`,
      `Сначала решите, какой ${first} вам нужен. Без этого легко начать сразу с чужого примера.`,
      '---',
      `# Оставьте место для ${second}`,
      `Когда ${first} уже выбран, добавьте ${second}. Так «${subject}» перестаёт быть спешкой и становится понятным делом.`,
      '---',
      `# Проверьте ${third}`,
      `Посмотрите, хватает ли вам ${third}. Если нет, вернитесь на шаг назад, а не добавляйте ещё одну задачу.`,
      '---',
      `# Соберите порядок`,
      `Сначала ${first}, потом ${second}, в конце ${third}. Этот порядок можно повторить завтра без новых правил.`,
      '---',
      `# Что сделать сегодня`,
      `Выберите один ${first} и доведите его до ${third}. Этого достаточно, чтобы «${subject}» сдвинулся с места.`,
    ].join('\n\n')
  }
  if (angle === 'list') {
    return [
      `# Что важно в теме «${subject}»`,
      `Держите рядом три вещи: ${first}, ${second} и ${third}. Если выпадает одна, текст сразу становится общим.`,
      '---',
      `# Короткий список`,
      `- ${first} показывает, с чего начать`,
      `- ${second} не даёт сбиться в середине`,
      `- ${third} закрывает тему, а не оставляет её на потом`,
      '---',
      `# Что убрать`,
      `Уберите всё, что не относится к ${first} или ${second}. «${subject}» читается легче, когда в кадре нет лишних обещаний.`,
      '---',
      `# Как это звучит`,
      `> ${subject} складывается из ${first}, ${second} и ${third}.`,
      '---',
      `# С чего вернуться`,
      `Когда будете собираться снова, начните с ${first}. ${third} оставьте на последний слайд, чтобы было чем закончить.`,
    ].join('\n\n')
  }
  if (angle === 'story') {
    return [
      `# Обычное утро с темой «${subject}»`,
      `Сначала всё выглядело знакомо. Потом ${first} оказался важнее, чем казалось в начале.`,
      '---',
      `# Где появился ${second}`,
      `Дальше добавился ${second}. Из-за него «${subject}» перестал быть фоном и стал моментом, который хочется повторить.`,
      '---',
      `# Чем всё закончилось`,
      `${third} поставил точку. Теперь про «${subject}» можно рассказать целиком, а не одним обрывком.`,
      '---',
      `# Фраза, которая осталась`,
      `> ${first} открывает разговор, а ${third} удерживает его до конца.`,
      '---',
      `# Если рассказывать дальше`,
      `Возьмите свой пример про «${subject}» и проведите его через ${first}, ${second} и ${third}. Так история будет понятна без пояснений.`,
    ].join('\n\n')
  }
  const titles = [`${subject}: с чего начать`, `Про ${subject} простыми словами`, `${first} меняет «${subject}»`]
  const title = titles[seed % titles.length] ?? titles[0]!
  return [
    `# ${title}`,
    `Если убрать ${first}, от «${subject}» останется только привычка. Поэтому с него и стоит начать.`,
    '---',
    `# Зачем здесь ${second}`,
    `${second} делает тему заметной сразу, а не в конце дня. Без него «${subject}» легко отложить.`,
    '---',
    `# Три опоры`,
    `- ${first} задаёт начало`,
    `- ${second} держит внимание`,
    `- ${third} помогает закончить мысль`,
    '---',
    `# Одной фразой`,
    `> «${subject}» получается, когда есть ${first} и хватает ${second}.`,
    '---',
    `# Что забрать себе`,
    `В следующий раз начните с ${first}, а ${third} оставьте на финал. Так «${subject}» читается как история, а не как набор слов.`,
  ].join('\n\n')
}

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
      `# ${subject} по шагам`,
      `## Сначала ${first}`,
      `Так «${subject}» перестаёт быть общим словом и становится делом на сегодня.`,
      '---',
      `# Шаг 1. ${first}`,
      `Назовите, какое ${first} вы берёте для «${subject}». Один выбор лучше пяти сомнений.`,
      '---',
      `# Шаг 2. ${second}`,
      `Добавьте ${second}. Именно здесь «${subject}» начинает отличаться от чужого примера.`,
      '---',
      `# Шаг 3. ${third}`,
      `Закройте круг через ${third}. Без этого «${subject}» обрывается на полпути.`,
      '---',
      `# Повторите завтра`,
      `${first}, затем ${second}, затем ${third}. Это и есть ваш «${subject}».`,
    ].join('\n\n')
  }
  if (angle === 'list') {
    return [
      `# ${subject}: коротко`,
      `## ${first}, ${second}, ${third}`,
      `Три вещи, из которых складывается «${subject}».`,
      '---',
      `# Из чего состоит`,
      `- ${first} задаёт характер`,
      `- ${second} даёт ритм`,
      `- ${third} оставляет послевкусие`,
      '---',
      `# Что меняет вкус`,
      `Если усилить ${first}, «${subject}» становится ярче. Если забыть ${second}, остаётся спешка.`,
      '---',
      `# Запомните связку`,
      `> ${subject} = ${first} + ${second} + ${third}.`,
      '---',
      `# Сохраните список`,
      `Когда снова соберётесь вокруг «${subject}», начните с ${first}.`,
    ].join('\n\n')
  }
  if (angle === 'story') {
    return [
      `# История про ${subject}`,
      `## Всё началось с ${first}`,
      `Казалось, «${subject}» уже знакомо. Пока ${first} не стало главным.`,
      '---',
      `# Середина`,
      `Потом появилось ${second}. «${subject}» перестало быть фоном и стало моментом, который хочется повторить.`,
      '---',
      `# Чем кончилось`,
      `${third} закрыло историю. Теперь «${subject}» вспоминается целиком, а не обрывком.`,
      '---',
      `# Фраза, которая осталась`,
      `> ${first} открывает ${subject}, ${third} его удерживает.`,
      '---',
      `# Ваша очередь`,
      `Расскажите свой «${subject}» через ${first}, ${second} и ${third}.`,
    ].join('\n\n')
  }
  const hooks = [`${subject}, с которого стоит начать`, `Про ${subject} без воды`, `${subject}: ${first} решает`]
  const title = hooks[seed % hooks.length] ?? hooks[0]!
  return [
    `# ${title}`,
    `## ${first}`,
    `«${subject}» держится на ${first}. Уберите это, и останется пустая привычка.`,
    '---',
    `# Где живёт ${second}`,
    `${second} делает «${subject}» заметным. Не в конце дня, а в ту минуту, когда вы только начинаете.`,
    '---',
    `# Три вещи внутри`,
    `- ${first} задаёт тон`,
    `- ${second} держит паузу`,
    `- ${third} завершает «${subject}»`,
    '---',
    `# Одной строкой`,
    `> ${subject} хорош, когда есть ${first} и хватает ${second}.`,
    '---',
    `# Заберите себе`,
    `В следующий раз начните «${subject}» с ${first}, а ${third} оставьте на финал.`,
  ].join('\n\n')
}

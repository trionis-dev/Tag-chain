import type { Lang } from './strings'
import type { Goal } from './goals'

/** Words of the goals and the wardrobe: a table of its own, loaded with the screens that show them. {n} is a number. */
export const goalStrings = {
  uk: {
    title: 'Гардероб',
    count: 'Відкрито {n} з {m}',
    usual: 'Звичайний',
    worn: 'На тобі',
    back: 'Готово',
    won: 'Відкрито: {n}. Уже на тобі!',
    // The way to the dawn: {n} minutes free, {m} minutes (or a clock) left.
    step: '{n} хв на волі! До світанку {m}',
    left: 'До світанку лишилося {m}',
    dawn: 'Світанок!',
    free: 'Тебе не спіймали: 30 хвилин на волі',
    card: 'Мене не спіймали!',
    tasks: {
      metres: 'Пробіжи {n} м',
      minutes: 'Протримайся {n} хв',
      near: 'Проскоч упритул {n} разів',
      bribes: { runner: 'Відкупися {n} рази за забіг', chaser: 'Візьми {n} хабарі за забіг' },
      streak: 'Щоденний забіг {n} дні поспіль',
      catch: 'Спіймай утікача',
      beat: 'Побий виклик друга',
    },
    pieces: {
      green: 'зелене худі', red: 'червоне худі', violet: 'фіолетове худі', black: 'чорне худі', sun: 'жовта кепка', dark: 'чорна кепка',
      orange: 'помаранчева кепка', sea: 'бірюзове худі', snow: 'біла кепка', wine: 'вишневе худі', cream: 'кремове худі', dawn: 'худі «Світанок»',
      night: 'нічна форма', sand: 'піщана форма', winter: 'зимова форма',
    } as Record<string, string>,
  },
  en: {
    title: 'Wardrobe',
    count: '{n} of {m} open',
    usual: 'Usual',
    worn: 'Wearing it',
    back: 'Done',
    won: 'New: {n}. You are wearing it!',
    step: '{n} min free! {m} to dawn',
    left: '{m} left until dawn',
    dawn: 'Dawn!',
    free: 'Nobody caught you: 30 minutes free',
    card: 'Nobody caught me!',
    tasks: {
      metres: 'Run {n} m',
      minutes: 'Stay free for {n} min',
      near: 'Pass {n} times at arm’s length',
      bribes: { runner: 'Pay your way out {n} times in a run', chaser: 'Take {n} bribes in a run' },
      streak: 'Daily run {n} days in a row',
      catch: 'Catch the runner',
      beat: 'Beat a friend’s challenge',
    },
    pieces: {
      green: 'green hoodie', red: 'red hoodie', violet: 'violet hoodie', black: 'black hoodie', sun: 'yellow cap', dark: 'black cap',
      orange: 'orange cap', sea: 'teal hoodie', snow: 'white cap', wine: 'cherry hoodie', cream: 'cream hoodie', dawn: '“Dawn” hoodie',
      night: 'night uniform', sand: 'sand uniform', winter: 'winter uniform',
    } as Record<string, string>,
  },
}
/** What a goal asks for, in words. */
export function task(lang: Lang, g: Goal) {
  const t = goalStrings[lang].tasks[g.kind]
  return (typeof t === 'string' ? t : t[g.role]).replace('{n}', String(g.n))
}

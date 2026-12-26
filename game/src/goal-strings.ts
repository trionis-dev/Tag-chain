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
    // Too many at once to name.
    many: 'Відкрито речей: {n}. Усі в гардеробі!',
    // How far a long goal is.
    so: '{n}\u00a0з\u00a0{m}',
    km: 'км',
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
    // Over all runs together.
    sums: {
      metres: 'Пробіжи загалом {n}\u00a0км',
      near: 'Проскоч упритул загалом {n} разів',
      bribes: { runner: 'Відкупися загалом {n} разів', chaser: 'Візьми загалом {n} хабарів' },
      catch: 'Спіймай загалом {n} утікачів',
    },
    pieces: {
      green: 'зелене худі', red: 'червоне худі', violet: 'фіолетове худі', black: 'чорне худі', sun: 'жовта кепка', dark: 'чорна кепка',
      orange: 'помаранчева кепка', sea: 'бірюзове худі', snow: 'біла кепка', wine: 'вишневе худі', cream: 'кремове худі', dawn: 'худі «Світанок»',
      mint: 'м’ятна кепка', cobalt: 'синя кепка', denim: 'джинсове худі', rose: 'рожеве худі',
      night: 'нічна форма', sand: 'піщана форма', winter: 'зимова форма',
      forest: 'лісова форма', brick: 'цегляна форма', coal: 'вугільна форма', plum: 'сливова форма',
    } as Record<string, string>,
  },
  en: {
    title: 'Wardrobe',
    count: '{n} of {m} open',
    usual: 'Usual',
    worn: 'Wearing it',
    back: 'Done',
    won: 'New: {n}. You are wearing it!',
    many: '{n} new pieces. All in the wardrobe!',
    so: '{n}\u00a0of\u00a0{m}',
    km: 'km',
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
    sums: {
      metres: 'Run {n}\u00a0km in all',
      near: 'Pass {n} times at arm’s length in all',
      bribes: { runner: 'Pay your way out {n} times in all', chaser: 'Take {n} bribes in all' },
      catch: 'Catch {n} runners in all',
    },
    pieces: {
      green: 'green hoodie', red: 'red hoodie', violet: 'violet hoodie', black: 'black hoodie', sun: 'yellow cap', dark: 'black cap',
      orange: 'orange cap', sea: 'teal hoodie', snow: 'white cap', wine: 'cherry hoodie', cream: 'cream hoodie', dawn: '“Dawn” hoodie',
      mint: 'mint cap', cobalt: 'blue cap', denim: 'denim hoodie', rose: 'pink hoodie',
      night: 'night uniform', sand: 'sand uniform', winter: 'winter uniform',
      forest: 'forest uniform', brick: 'brick uniform', coal: 'coal uniform', plum: 'plum uniform',
    } as Record<string, string>,
  },
}
/** What a goal asks for, in words. */
export function task(lang: Lang, g: Goal) {
  const words = goalStrings[lang]
  const t = g.sum ? words.sums[g.kind as keyof typeof words.sums] : words.tasks[g.kind]
  return (typeof t === 'string' ? t : t[g.role]).replace('{n}', String(g.sum && g.kind === 'metres' ? g.n / 1000 : g.n))
}
/** How far a long goal is, in words ("3 of 5"; kilometres with one decimal, never rounded up). Empty for a goal of one run. */
export function sofar(lang: Lang, g: Goal, done: number | undefined) {
  if (done === undefined) return ''
  const km = g.kind === 'metres'
  return goalStrings[lang].so
    .replace('{n}', km ? (Math.floor(done / 100) / 10).toLocaleString(lang) : String(done))
    .replace('{m}', km ? `${g.n / 1000}\u00a0${goalStrings[lang].km}` : String(g.n))
}

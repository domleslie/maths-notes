// Every topic by grade, and making a set of questions.
import { LOWER } from './questions-89.js';
import { FET } from './questions-fet.js';
import { FS } from './questions-fs.js';

export const GRADES = [['8', 'Grade 8'], ['9', 'Grade 9'], ['10', 'Grade 10'], ['11', 'Grade 11'], ['12', 'Grade 12'], ['FS', 'FS Maths']];
/** { grade: [[branch, [[id, name, maker]]]] } */
export const TOPICS = { ...LOWER, ...FET, ...FS };
const ALL = new Map(Object.values(TOPICS).flatMap(groups => groups.flatMap(([, topics]) => topics.map(t => [t[0], t]))));
export const topicName = id => ALL.get(id)?.[1];
export const topicIds = () => [...ALL.keys()];
const keyOf = q => q.ask + (q.eq ?? []).join();

/** `n` questions on a topic, different from each other and from `avoid` as far as the topic allows. */
export function questions(id, level, n, avoid = []) {
  const make = ALL.get(id)[2], seen = new Set(avoid.map(keyOf)), out = [];
  for (let tries = 0; out.length < n; tries++) {
    const q = make(level);
    if (seen.has(keyOf(q)) && tries < 40 * n) continue;
    seen.add(keyOf(q)); out.push(q);
  }
  return out;
}

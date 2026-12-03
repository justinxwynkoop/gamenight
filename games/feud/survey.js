// Builds Family Feud question sets from the ProtoQA data (https://github.com/iesl/protoqa-data, CC BY 4.0),
// a collection of survey questions with ranked answers and counts. Its "scraped" files come from Family Feud
// fan sites. The data is NOT part of this repository: scripts/get-feud-sets.sh downloads it into data/surveys/
// (git-ignored) and builds sets into data/feud/ (also git-ignored for the generated ones).
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { validateSet } from './game.js';

import { makeSets as buildSets, parseSurveyLines } from './survey-data.js';
export { tidyQuestion, tidyAnswer, toQuestion } from './survey-data.js';

export function makeSets(lines, options) {
  const made = buildSets(lines, options);
  for (const { set } of made) validateSet(set);
  return made;
}

// ---------- a random board on demand, from the survey files in data/surveys/ ----------
const surveyFiles = (dataDir) => {
  const dir = path.join(dataDir, 'surveys');
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(dir, f)) : [];
};

/** A source of random Family Feud sets. The parsed files are dropped after a while without use. */
export function createRandomSurvey({ dataDir, keepMs = 10 * 60 * 1000, rng = Math.random } = {}) {
  let loaded = null; // Promise of the parsed lines
  let timer = null;
  const touch = () => { clearTimeout(timer); timer = setTimeout(() => { loaded = null; }, keepMs); timer.unref?.(); };
  return {
    available: () => surveyFiles(dataDir).length > 0,
    status: () => ({ available: surveyFiles(dataDir).length > 0, loaded: !!loaded, help: 'Run ./scripts/get-feud-sets.sh on the server computer to download the survey data (it stays there).' }),
    async make(options = {}) {
      const files = surveyFiles(dataDir);
      if (!files.length) throw Object.assign(new Error('The survey data is not installed on this server yet'), { code: 'no-dataset' });
      loaded ??= Promise.all(files.map((f) => readFile(f, 'utf8'))).then((texts) => texts.flatMap(parseSurveyLines))
        .catch((e) => { loaded = null; throw e; });
      const lines = await loaded;
      touch();
      const [made] = makeSets(lines, { sets: 1, seed: Math.floor(rng() * 4294967296), family: options.family !== false, titlePrefix: 'Random survey' });
      if (!made) throw new Error('Not enough questions match those choices');
      const when = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      made.set.title = `Random survey · ${when}`;
      return { set: made.set, date: null };
    },
  };
}

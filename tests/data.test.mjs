import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const context = {};
vm.createContext(context);
vm.runInContext(read('data.js'), context, { filename: 'data.js' });
const { mergeWorkbooks, migrateLegacyProgress, relationText, SOURCES } = context.JlptData;

const VOCAB = ['id', 'kanji', 'reading', 'vi', 'en', 'level', 'group', 'pos', 'script', 'family_id'];
const QUIZ = ['id', 'direction', 'tier', 'prompt', 'answer', 'd1', 'd2', 'd3', 'd1_id', 'd2_id', 'd3_id', 'word_id', 'trap_id', 'signal'];
const n2 = {
  file: 'N2_Master.xlsx', legacyIds: true,
  vocab: [VOCAB,
    [1, '辞書', 'じしょ', '', 'dictionary', 'N5', 'Chỉ làm nhiễu', 'n', 'kanji', ''],
    [2, '意地', 'いじ', 'ý chí', '', 'N3', 'Cầu nối N3-N5', 'n', 'kanji', 7],
    [3, '鉢', 'はち', 'chậu', '', 'N2', 'N2 cốt lõi', 'n', 'kanji', 7]],
  quiz: [QUIZ, [1, 'JP2VN', 1, '鉢', 'chậu', 'từ điển', 'ý chí', 'x', 1, 2, 2, 3, 1, 'semantic']],
};
const n1 = {
  file: 'N1_Master.xlsx',
  vocab: [VOCAB,
    [1, '意地', 'いじ', 'tính bướng', 'obstinacy', 'N1', 'N1 cốt lõi', 'n', 'kanji', 4],
    [2, '辞書', 'じしょ', 'từ điển', '', 'N5', 'Cầu nối N2-N5', 'n', 'kanji', ''],
    [3, '間柄', 'あいだがら', 'mối quan hệ', '', 'N1', 'N1 cốt lõi', 'n', 'kanji', 4]],
  quiz: [QUIZ, [1, 'VN2JP', 3, 'mối quan hệ', '間柄', '', '', '', 1, 2, 3, 3, 1, 'kanji1']],
};

function testDuplicatesMergeIntoOneWord() {
  const { words } = mergeWorkbooks([n2, n1]);
  assert.equal(words.length, 4, 'same kanji + reading is one word');
  const iji = words.find((w) => w.k === '意地');
  assert.equal(iji.l, 'N1', 'the harder level wins');
  assert.equal(iji.m, 'ý chí', 'the first meaning is kept');
  const jisho = words.find((w) => w.k === '辞書');
  assert.equal(jisho.m, 'từ điển', 'a missing meaning is filled from a later file');
  assert.equal(jisho.g, 'Cầu nối N2-N5', 'a distractor-only word becomes studyable when another file lists it');
  assert.equal(words.find((w) => w.k === '鉢').f, 'N2_Master.xlsx#7', 'family ids are scoped to their file');
}

function testEachWordKnowsItsFileAndId() {
  const { words } = mergeWorkbooks([n2, n1]);
  const iji = words.find((w) => w.k === '意地');
  assert.deepEqual(JSON.parse(JSON.stringify(iji.src)), [['N2_Master.xlsx', 2, 'Cầu nối N3-N5'], ['N1_Master.xlsx', 1, 'N1 cốt lõi']], 'a merged word keeps the id it has in every file');
}

function testQuizReferencesFollowTheMerge() {
  const { quiz } = mergeWorkbooks([n2, n1]);
  assert.deepEqual(Array.from(quiz[0].o), ['辞書|じしょ', '意地|いじ', '意地|いじ']);
  assert.equal(quiz[1].w, '間柄|あいだがら');
  assert.deepEqual(Array.from(quiz[1].o), ['意地|いじ', '辞書|じしょ', '間柄|あいだがら'], 'ids are local to each file');
}

function testRelationNamesWhatTwoWordsShare() {
  assert.equal(relationText({ k: '黒字', r: 'くろじ' }, { k: '漢字', r: 'かんじ' }), 'chung chữ 字', 'the shared kanji is named, wherever it sits');
  assert.equal(relationText({ k: '紹介', r: 'しょうかい' }, { k: '照会', r: 'しょうかい' }), 'cùng cách đọc しょうかい');
  assert.equal(relationText({ k: '空ろ', r: 'うつろ' }, { k: '生臭い', r: 'なまぐさい' }), '', 'no claim when nothing is shared');
  assert.equal(relationText({ k: '上がる', r: 'あがる', f: 'x#1' }, { k: '揚げる', r: 'あげる', f: 'x#1' }), 'nằm trong cùng nhóm từ dễ nhầm');
}

function testLegacyProgressMovesToWordKeys() {
  const { legacy } = mergeWorkbooks([n2, n1]);
  const migrated = migrateLegacyProgress({ 3: { b: 2, s: 1, c: 1, w: 0, t: 5 }, 999: { b: 1 } }, legacy);
  assert.deepEqual(Object.keys(migrated), ['鉢|はち'], 'only ids from legacy files are migrated');
}

function testMissingColumnsAreReported() {
  assert.throws(() => mergeWorkbooks([{ file: 'x.xlsx', vocab: [['id', 'kanji']] }]), /x\.xlsx: sheet Vocab thiếu cột reading, vi, level/);
}

function testSourcesExist() {
  SOURCES.forEach((s) => assert.ok(fs.existsSync(path.join(root, s.file)), s.file + ' is listed in data.js but missing'));
}

function testNoComments() {
  const html = read('index.html');
  const scripts = [['data.js', read('data.js')]].concat(
    [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m, i) => ['index.html script ' + i, m[1]]),
    [['index.html style', html.match(/<style>([\s\S]*?)<\/style>/)[1]]]);
  for (const [name, src] of scripts) {
    const code = src.replace(/'(?:\.|[^'\\n])*'|"(?:\.|[^"\\n])*"|`(?:\.|[^`\])*`|\/(?![*/])(?:\.|\[[^\]\n]*\]|[^/\\n\[])+\/[gimsuy]*/g, '""');
    assert.doesNotMatch(code, /\/\*|(^|[^:])\/\//m, name + ' has a code comment. Project rule: no comments; put the fact in README.md.');
  }
  assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>|<style>[\s\S]*?<\/style>/g, ''), /<!--/, 'index.html has an HTML comment; put the fact in README.md.');
}

testDuplicatesMergeIntoOneWord();
testEachWordKnowsItsFileAndId();
testQuizReferencesFollowTheMerge();
testRelationNamesWhatTwoWordsShare();
testLegacyProgressMovesToWordKeys();
testMissingColumnsAreReported();
testSourcesExist();
testNoComments();
console.log('data tests passed');

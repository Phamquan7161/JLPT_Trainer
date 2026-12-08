(function (root) {
  'use strict';

  const SOURCES = [
    { file: 'data/N2_Master.xlsx', name: 'Từ vựng N2', legacyIds: true },
    { file: 'data/DongTu_ThaoLe.xlsx', name: 'Động từ cô Thảo Lê', legacyIds: true },
    { file: 'data/N1_Master.xlsx', name: 'Từ vựng N1' },
  ];
  const LEVEL_ORDER = ['N1', 'N2', 'N3', 'N4', 'N5'];
  const DISTRACTOR_ONLY_GROUP = 'Chỉ làm nhiễu';

  const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const rank = (level) => { const i = LEVEL_ORDER.indexOf(level); return i < 0 ? LEVEL_ORDER.length : i; };

  function columns(header, required, sheetName, file) {
    const at = {};
    header.forEach((h, i) => { at[text(h).toLowerCase()] = i; });
    const missing = required.filter((h) => at[h] === undefined);
    if (missing.length) throw new Error(file + ': sheet ' + sheetName + ' thiếu cột ' + missing.join(', '));
    return (row, h) => (at[h] === undefined ? '' : row[at[h]]);
  }

  function wordKey(kanji, reading) { return kanji + '|' + reading; }

  function mergeWorkbooks(books) {
    const words = [];
    const byKey = new Map();
    const quiz = [];
    const legacy = new Map();
    books.forEach((book) => {
      const remap = new Map();
      const vocab = book.vocab || [];
      if (!vocab.length) throw new Error(book.file + ': thiếu sheet Vocab');
      const col = columns(vocab[0], ['id', 'kanji', 'reading', 'vi', 'level'], 'Vocab', book.file);
      vocab.slice(1).forEach((row) => {
        const id = num(col(row, 'id'));
        const kanji = text(col(row, 'kanji'));
        const reading = text(col(row, 'reading'));
        if (!id || (!kanji && !reading)) return;
        const family = num(col(row, 'family_id'));
        const key = wordKey(kanji, reading);
        const word = {
          i: key, k: kanji, r: reading, m: text(col(row, 'vi')), e: text(col(row, 'en')),
          l: text(col(row, 'level')).toUpperCase() || 'Khác', g: text(col(row, 'group')) || 'Chung',
          p: text(col(row, 'pos')), f: family ? book.file + '#' + family : '',
        };
        word.src = [[book.file, id, word.g]];
        if (book.legacyIds && !legacy.has(id)) legacy.set(id, key);
        const kept = byKey.get(key);
        if (kept) {
          if (rank(word.l) < rank(kept.l)) kept.l = word.l;
          if (!kept.m) kept.m = word.m;
          if (!kept.e) kept.e = word.e;
          if (!kept.f) kept.f = word.f;
          if (kept.g === DISTRACTOR_ONLY_GROUP && word.g !== DISTRACTOR_ONLY_GROUP) kept.g = word.g;
          kept.src.push(word.src[0]);
          remap.set(id, kept.i);
          return;
        }
        remap.set(id, word.i);
        byKey.set(key, word);
        words.push(word);
      });
      const rows = book.quiz || [];
      if (!rows.length) return;
      const q = columns(rows[0], ['direction', 'word_id', 'd1_id', 'd2_id', 'd3_id'], 'Quiz', book.file);
      const ref = (v) => remap.get(num(v)) || '';
      rows.slice(1).forEach((row) => {
        const w = ref(q(row, 'word_id'));
        if (!w) return;
        quiz.push({
          d: text(q(row, 'direction')).toUpperCase(), w,
          o: [ref(q(row, 'd1_id')), ref(q(row, 'd2_id')), ref(q(row, 'd3_id'))],
          t: [text(q(row, 'd1')), text(q(row, 'd2')), text(q(row, 'd3'))],
        });
      });
    });
    return { words, quiz, legacy };
  }

  function isKanji(ch) { return /[㐀-鿿]/.test(ch); }

  function relationText(a, b) {
    const parts = [];
    if (a.r && a.r === b.r) parts.push('cùng cách đọc ' + a.r);
    const shared = Array.from(new Set(Array.from(a.k || '').filter((ch) => isKanji(ch) && (b.k || '').indexOf(ch) >= 0)));
    if (shared.length) parts.push('chung chữ ' + shared.join('、'));
    if (!parts.length && a.f && a.f === b.f) parts.push('nằm trong cùng nhóm từ dễ nhầm');
    return parts.join(', ');
  }

  function migrateLegacyProgress(oldProgress, legacy) {
    const out = {};
    Object.keys(oldProgress || {}).forEach((id) => {
      const key = legacy.get(Number(id));
      if (key) out[key] = oldProgress[id];
    });
    return out;
  }

  root.JlptData = { SOURCES, DISTRACTOR_ONLY_GROUP, mergeWorkbooks, migrateLegacyProgress, relationText, wordKey };
})(typeof window !== 'undefined' ? window : globalThis);

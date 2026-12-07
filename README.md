# JLPT Trainer

Vocabulary practice for JLPT N1–N5, Japanese ⇄ Vietnamese, with Leitner spaced repetition. Static site on GitHub Pages: https://phamquan7161.github.io/JLPT_Trainer/ (no login).

## Data

The page reads the Excel files listed in `SOURCES` in `data.js`:

| File | Content |
| --- | --- |
| `data/N2_Master.xlsx` | N2 core words plus N3–N5 bridge words |
| `data/DongTu_ThaoLe.xlsx` | 184 verbs (Thảo Lê) |
| `data/N1_Master.xlsx` | N1 core words plus N2–N5 bridge words |

To change words, edit the .xlsx and upload it to the `data/` folder on GitHub with the same name (Add file → Upload files). The site picks it up within a minute or two. A new file name also needs a line in `SOURCES`.

Each file needs a **Vocab** sheet with `id, kanji, reading, vi, level` (optional `en, group, pos, family_id`). A **Quiz** sheet (`direction, word_id, d1_id, d2_id, d3_id`, optional `trap_id, signal, d1, d2, d3`) holds curated questions; a word without one gets a question built in the browser, with wrong options taken from words sharing a kanji, the same reading or family, then the same part of speech and level. Words in the group `Chỉ làm nhiễu` are only used as wrong options.

Visitors can also add their own .xlsx files under **Dữ liệu và tiến độ → Thêm file Excel**. Those stay in that browser (IndexedDB) and are not uploaded anywhere.

### Merge rules

A word is identified by kanji + reading. When several files list the same word, it appears once: the first file's row is kept, the harder level wins, and an empty meaning, English gloss or family is filled from the later row. A distractor-only word becomes studyable if another file lists it in a study group. `id` and `family_id` only link rows inside one file.

## Progress

Progress is stored per browser in `localStorage` (`jlpt.progress.v2`, keyed by kanji + reading); **Sao lưu tiến độ** downloads it as JSON and **Khôi phục tiến độ** merges a backup (newer answer wins). On first load, progress from the old N2 Trainer (`n2trainer.progress.v1`, numeric ids of N2_Master and DongTu_ThaoLe) is converted. A word's box goes up by one on a correct answer (max 5) and back to 1 on a wrong one; it is due again after 0, 1, 3, 7 or 16 days for boxes 1–5.

The **Học** button takes due words first (weakest box, oldest first), then new words, then early review of words not yet due.

## Screen states

All transitions go through `go()` in `index.html`, which rejects any transition not in `TRANSITIONS`.

| State | Screen | Moves to |
| --- | --- | --- |
| loading | Đang tải từ vựng | home (data loaded), error (load failed) |
| error | Không tải được dữ liệu | loading (Thử lại) |
| home | Level picker, size, Học button, options | question (Học), loading (file added or removed) |
| question | Quiz, options enabled | feedback (answer), result (Esc/✕ after ≥1 answer), home (Esc/✕ before any answer) |
| feedback | Quiz, answer shown | question (next), result (last question or Esc/✕), home |
| result | Kết quả | question (Ôn lại câu sai), home |

Keys: `1`–`4` answer, `R` reading, `S` speak, `Enter` next, `Esc` end.

## Checks

`node tests/data.test.mjs` tests the merge rules and legacy progress conversion, checks that every file in `SOURCES` exists, and fails on code comments (project rule: no comments; facts go in this README).

Excel files are read with SheetJS from `cdn.sheetjs.com`.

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

A word is identified by kanji + reading. When several files list the same word, it appears once: the first file's row is kept, the harder level wins, and an empty meaning, English gloss or family is filled from the later row. A distractor-only word becomes studyable if another file lists it in a study group. `id` and `family_id` only link rows inside one file. Each word keeps its `id` and group from every file (`src`), which the sets on the home page use.

## Choosing words

Each Excel file is one **Bộ từ** on the home page, named by `name` in `SOURCES` (an added file uses its file name). A set holds the file's own rows, so a word listed in two files counts in both sets; rows in `Chỉ làm nhiễu` in that file are not asked. **Phạm vi** limits the set to the rows whose `id` is between two numbers; choosing a set fills in its whole span, and **Cả bộ** puts it back. **Số câu mỗi lượt** next to **Học** takes any whole number from 1 (default 20; a round holds fewer when the range has fewer words). **Tùy chọn** holds the question directions and, when the set has more than one, its groups. Old settings are converted on load: the earlier file-range mode keeps its file and numbers; level mode becomes the file with the most words in the old levels, whole. Settings are kept in `localStorage` (`jlpt.settings.v1`).

After each answer the correct word is read aloud (Web Speech API, Japanese voice) unless **Tự đọc** (quiz bar, or **Tùy chọn → Phát âm**) is off; moving on or ending the round stops it.

After a wrong answer the page says what the chosen word shares with the right one (same reading, shared kanji, or same family), computed by `relationText` in `data.js`. The Quiz sheet's `trap_id` and `signal` columns are not used: in N1_Master 1,268 of 2,299 `kanji1` labels name a pair that doesn't share its first kanji.

Wrong options built in the browser have the same part of speech as the answer when both have one (if three such words can't be found, any part of speech fills the rest), never start with the same meaning phrase, and on Nhật → Việt questions never share the answer's spelling (脅かす おどかす/おびやかす would both be right). The Quiz sheet row is used only the first time a word is asked; later showings, **Ôn lại câu sai** and **Từ hay sai** build fresh wrong options and pick the direction again.

## Progress

Progress is stored per browser in `localStorage` (`jlpt.progress.v2`, keyed by kanji + reading); **Sao lưu tiến độ** downloads it as JSON and **Khôi phục tiến độ** merges a backup (for each word, the later last answer wins). On first load, progress from the old N2 Trainer (`n2trainer.progress.v1`, numeric ids of N2_Master and DongTu_ThaoLe) is converted. A word's box goes up by one on a correct answer given when the word is due or new (max 5), and back to 1 on any wrong answer. A correct answer before the word is due (an early review, or a word answered correctly earlier the same day in **Ôn lại câu sai** or **Từ hay sai**) is counted but changes neither the box nor the due clock `t`; a word just answered wrong is in box 1, which is due at once, so the next correct answer moves it to box 2. `a` is the time of the last answer, which restoring a backup compares (the later one wins; `t` when `a` is missing). A word is due again after 0, 1, 3, 7 or 16 days for boxes 1–5, and counts as **đã thuộc** from box 4: three correct answers in a row, each on its due day.

The **Học** button takes due words first (weakest box, oldest first), then new words in `id` order, then early review of words not yet due. **Xem từ hay sai** lists the chosen words answered wrong at least once and not yet đã thuộc, most wrong answers first, and starts a round with the top ones. Each question says whether the word is new (**Từ mới**) or a review (**Ôn**).

The round in progress is saved in `localStorage` (`jlpt.session.v1`) after every answer, so a reload shows the same question, or its feedback if it was already answered; answers are recorded once, when given. Finishing the round, or leaving it before any answer, deletes it, and a saved round whose words are no longer loaded is dropped. A round ended early with Esc/✕ can be picked up from the result screen (**Tiếp tục lượt này**).

## Screen states

All transitions go through `go()` in `index.html`, which rejects any transition not in `TRANSITIONS`.

| State | Screen | Moves to |
| --- | --- | --- |
| loading | Đang tải từ vựng | home (data loaded), question (a saved round continues, then feedback if it was answered), error (load failed) |
| error | Không tải được dữ liệu | loading (Thử lại) |
| home | Set, range, mastery, Học button, options | question (Học), weak (Xem từ hay sai), loading (file added or removed) |
| weak | Từ hay sai | question (Học lại), home |
| question | Quiz, options enabled | feedback (answer), result (Esc/✕ after ≥1 answer), home (Esc/✕ before any answer) |
| feedback | Quiz, answer shown | question (next), result (last question or Esc/✕) |
| result | Kết quả | question (Tiếp tục lượt này, Ôn lại câu sai), home |

Keys: `1`–`4` answer, `R` reading and `S` hear (before answering only on Nhật → Việt questions, so the answer isn't given away), `S` hear and `Enter` next after answering, `Esc` end. The line under the quiz lists only the keys that work at that moment. A second click of a double-click is ignored on the answer options, so double-clicking **Học** does not answer question 1.

## Checks

`python -X utf8 tests/ui.test.py [evidence-folder]` drives the page in Chromium (Playwright) at a laptop window size (1366×657) against a local server (`python -m http.server 8765`, or set `JLPT_URL`): converting old settings, sets and ranges and their errors, a typed round size that is checked and kept after a reload, new words in id order, the next button staying on screen after a wrong answer, reading aloud and the Tự đọc switch, continuing a round after a reload, the result, the retry round, Từ hay sai, that an early correct answer doesn't raise the box, continuing after Esc, and that R/S reveal nothing on Việt → Nhật questions.

`node tests/data.test.mjs` tests the merge rules, `relationText` and legacy progress conversion, checks that every file in `SOURCES` exists, and fails on code comments (project rule: no comments; facts go in this README).

Excel files are read with SheetJS from `cdn.sheetjs.com`.

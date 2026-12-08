import os
import sys

import openpyxl
from playwright.sync_api import expect, sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get('JLPT_URL', 'http://127.0.0.1:8765/')
EVIDENCE = sys.argv[1] if len(sys.argv) > 1 else None
LAPTOP = {'width': 1366, 'height': 657}
MERGE_ORDER = ['N2_Master.xlsx', 'DongTu_ThaoLe.xlsx', 'N1_Master.xlsx']

SPEECH_SPY = """
window.__spoken = []; window.__cancels = 0;
speechSynthesis.speak = (u) => window.__spoken.push(u.text);
speechSynthesis.cancel = () => { window.__cancels++; };
"""


def sheet(file):
    rows = list(openpyxl.load_workbook(os.path.join(ROOT, 'data', file), read_only=True)['Vocab'].iter_rows(values_only=True))
    return [dict(zip(rows[0], r)) for r in rows[1:]]


def key_of(r):
    return ((r['kanji'] or '').strip(), (r['reading'] or '').strip())


def merged_meanings():
    found = {}
    for file in MERGE_ORDER:
        for r in sheet(file):
            m, e = found.get(key_of(r), ('', ''))
            found[key_of(r)] = (m or (r['vi'] or '').strip(), e or (r['en'] or '').strip())
    return {k: (m or e)[:1].upper() + (m or e)[1:] for k, (m, e) in found.items()}


def words_in_range(file, first, last):
    meanings = merged_meanings()
    return [{'text': key_of(r)[0] or key_of(r)[1], 'reading': key_of(r)[1], 'meaning': meanings[key_of(r)]}
            for r in sheet(file) if first <= r['id'] <= last and r['group'] != 'Chỉ làm nhiễu']


def shot(page, name):
    if EVIDENCE:
        page.screenshot(path=os.path.join(EVIDENCE, name))


def in_viewport(page, selector):
    box = page.locator(selector).bounding_box()
    return box is not None and box['y'] >= 0 and box['y'] + box['height'] <= LAPTOP['height']


def open_home(browser, settings=None):
    page = browser.new_page(viewport=LAPTOP)
    page.add_init_script(SPEECH_SPY)
    page.goto(URL)
    expect(page.locator('#scr-home')).to_be_visible(timeout=60000)
    if settings is not None:
        page.evaluate('(s) => localStorage.setItem("jlpt.settings.v1", JSON.stringify(s))', settings)
        page.reload()
        expect(page.locator('#scr-home')).to_be_visible(timeout=60000)
    return page


def answer(page, word, right):
    texts = page.locator('#qopts .opt span:last-child').all_inner_texts()
    assert word['meaning'] in texts, 'correct meaning %r not among %r' % (word['meaning'], texts)
    idx = next(i for i, t in enumerate(texts) if (t == word['meaning']) == right)
    page.keyboard.press(str(idx + 1))
    expect(page.locator('#qafter')).to_be_visible()


def test_old_settings_are_migrated(browser):
    page = open_home(browser, {'pick': 'range', 'range': {'file': 'N1_Master.xlsx', 'from': 1, 'to': 500}, 'levels': ['N1'], 'dirs': ['JP2VN'], 'size': 10})
    expect(page.get_by_label('Từ vựng N1')).to_be_checked()
    expect(page.locator('#range-to')).to_have_value('500')
    expect(page.locator('#size')).to_have_value('10')
    page.close()
    page = open_home(browser, {'pick': 'level', 'levels': ['N2'], 'excludedGroups': [], 'dirs': ['JP2VN', 'VN2JP'], 'size': 20})
    expect(page.get_by_label('Từ vựng N2')).to_be_checked()
    expect(page.locator('#range-from')).to_have_value('1')
    page.close()


def test_choosing_a_set_and_range(page):
    assert page.locator('#sets label').first.inner_text().startswith('Động từ cô Thảo Lê')
    expect(page.get_by_label('Từ vựng N1')).to_be_checked()
    expect(page.locator('#btn-range-all')).to_be_hidden()
    page.get_by_label('Động từ cô Thảo Lê').check()
    expect(page.locator('#sets')).to_contain_text('Động từ cô Thảo Lê 184 từ')
    expect(page.locator('#range-from')).to_have_value('10001')
    expect(page.locator('#range-to')).to_have_value('10184')
    expect(page.locator('#mastery')).to_have_text('Đã thuộc 0/184 từ · đang học 0 · chưa học 184')
    page.locator('#range-from').fill('10100')
    page.locator('#range-to').fill('10050')
    page.locator('#range-to').press('Tab')
    expect(page.locator('#range-error')).to_have_text('Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc.')
    expect(page.locator('#range-to')).to_have_attribute('aria-invalid', 'true')
    expect(page.locator('#btn-start')).to_be_disabled()
    shot(page, 'range-error.png')
    page.locator('#btn-range-all').click()
    expect(page.locator('#range-error')).to_have_text('')
    expect(page.locator('#range-to')).to_have_value('10184')

    page.get_by_label('Từ vựng N1').check()
    page.locator('#range-to').fill('20')
    page.locator('#range-to').press('Tab')
    page.locator('#options summary').click()
    page.get_by_label('Việt → Nhật').uncheck()
    page.locator('#options summary').click()
    page.locator('#size').fill('0')
    page.locator('#size').press('Tab')
    expect(page.locator('#size-error')).to_have_text('Nhập số nguyên từ 1 trở lên.')
    expect(page.locator('#btn-start')).to_be_disabled()
    page.locator('#size').fill('7')
    page.locator('#size').press('Tab')
    expect(page.locator('#start-detail')).to_have_text('Lượt này: 7 từ mới, bắt đầu từ số 1.')
    page.locator('#size').fill('10')
    page.locator('#size').press('Tab')
    expect(page.locator('#btn-start')).to_have_text('Học')
    expect(page.locator('#start-detail')).to_have_text('Lượt này: 10 từ mới, bắt đầu từ số 1.')
    page.reload()
    expect(page.locator('#size')).to_have_value('10', timeout=60000)
    shot(page, 'home.png')


def test_round(page, words):
    page.locator('#btn-start').dblclick()
    expect(page.locator('#scr-quiz')).to_be_visible()
    expect(page.locator('#qafter')).to_be_hidden()
    for n in range(10):
        word = words[n]
        expect(page.locator('#qpos')).to_have_text(str(n + 1))
        expect(page.locator('#qprompt')).to_have_text(word['text'])
        if n == 2:
            page.locator('#btn-sound').click()
            expect(page.locator('#btn-sound')).to_have_text('🔇 Tự đọc: tắt')
        heard = len(page.evaluate('window.__spoken'))
        answer(page, word, right=n != 0)
        spoken = page.evaluate('window.__spoken')
        if n == 2:
            assert len(spoken) == heard, 'spoke although auto reading is off'
            page.locator('#btn-sound').click()
            page.locator('#btn-next').focus()
        else:
            assert spoken[-1] == word['reading'], 'expected to hear %s, got %s' % (word['reading'], spoken[-1:])
        if n == 3:
            page.locator('#btn-sound').focus()
            page.keyboard.press('Enter')
            expect(page.locator('#btn-sound')).to_have_text('🔇 Tự đọc: tắt')
            expect(page.locator('#qpos')).to_have_text('4')
            page.keyboard.press('Enter')
            expect(page.locator('#btn-sound')).to_have_text('🔊 Tự đọc: bật')
            page.locator('#btn-next').focus()
        if n == 0:
            expect(page.locator('#qverdict')).to_have_text('✘ Chưa đúng')
            assert in_viewport(page, '#btn-next'), 'the next button is below the fold at 1366x657 after a wrong answer'
            shot(page, 'feedback-wrong.png')
        if n == 4:
            page.reload()
            expect(page.locator('#qafter')).to_be_visible(timeout=60000)
            expect(page.locator('#qpos')).to_have_text('5')
            expect(page.locator('#qscore')).to_have_text('4')
        cancels = page.evaluate('window.__cancels')
        page.keyboard.press('Enter')
        assert page.evaluate('window.__cancels') > cancels, 'speech is not stopped when moving on'
    expect(page.locator('#scr-result')).to_be_visible()
    expect(page.locator('#rscore')).to_have_text('9 / 10 (90%)')
    expect(page.locator('#rmastery')).to_have_text('Trong Từ vựng N1 (số 1–20): đã thuộc 0 · đang học 10 · chưa học 10.')
    expect(page.locator('#btn-continue')).to_be_hidden()
    expect(page.locator('#rwrong tr')).to_have_count(1)
    shot(page, 'result.png')


def test_retry_and_weak_words(page, words):
    page.locator('#btn-retry').click()
    expect(page.locator('#qmeta')).to_contain_text('Ôn lại câu sai · Ôn ·')
    page.keyboard.press('Escape')
    expect(page.locator('#scr-home')).to_be_visible()
    expect(page.locator('#mastery')).to_contain_text('đang học 10')
    expect(page.locator('#btn-weak')).to_have_text('Xem từ hay sai (1)')
    page.locator('#btn-weak').click()
    expect(page.locator('#wlist tr')).to_have_count(1)
    expect(page.locator('#wlist')).to_contain_text(words[0]['text'])
    shot(page, 'weak.png')
    box = lambda: page.evaluate('(k) => JSON.parse(localStorage.getItem("jlpt.progress.v2"))[k].b', words[0]['text'] + '|' + words[0]['reading'])
    for expected_box in (2, 2):
        page.locator('#btn-weak-start').click()
        expect(page.locator('#qmeta')).to_contain_text('Từ hay sai')
        expect(page.locator('#qprompt')).to_have_text(words[0]['text'])
        answer(page, words[0], right=True)
        assert box() == expected_box, 'a correct answer before the word is due must not raise its box (got %s)' % box()
        page.keyboard.press('Enter')
        page.locator('#btn-home').click()
        page.locator('#btn-weak').click()


def test_continue_after_escape(page):
    page.locator('#btn-weak-home').click()
    page.locator('#btn-start').click()
    page.keyboard.press('1')
    page.keyboard.press('Escape')
    expect(page.locator('#btn-continue')).to_have_text('Tiếp tục lượt này (còn 9 câu)')
    assert in_viewport(page, '#btn-continue')
    page.keyboard.press('Enter')
    expect(page.locator('#qpos')).to_have_text('2')
    page.keyboard.press('Escape')
    page.locator('#btn-home').click()


def test_reading_is_hidden_when_asked_in_vietnamese(page):
    page.locator('#options summary').click()
    page.get_by_label('Việt → Nhật').check()
    page.get_by_label('Nhật → Việt').uncheck()
    page.locator('#btn-start').click()
    expect(page.locator('#qkeys')).not_to_contain_text('cách đọc')
    page.keyboard.press('r')
    page.keyboard.press('s')
    expect(page.locator('#qreading')).to_have_text('')
    page.keyboard.press('Escape')
    expect(page.locator('#scr-home')).to_be_visible()


def run():
    words = words_in_range('N1_Master.xlsx', 1, 20)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        test_old_settings_are_migrated(browser)
        page = open_home(browser)
        test_choosing_a_set_and_range(page)
        test_round(page, words)
        test_retry_and_weak_words(page, words)
        test_continue_after_escape(page)
        test_reading_is_hidden_when_asked_in_vietnamese(page)
        browser.close()
    print('ui tests passed')


run()

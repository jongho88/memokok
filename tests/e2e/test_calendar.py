# 달력: 달 이동, 반복 점, 이달 전체 목록(지난 일정 흐리게), '일정 추가' 흐름


def days_with_dots(pg):
    return pg.evaluate("[...document.querySelectorAll('.day:not(.out)')].filter(d => d.querySelector('.dots i')).map(d => d.dataset.day)")


def test_month_navigation_and_repeat_dots(t):
    pg = t.page()
    t.save(pg, '에어필터 바꾸기 12월 20일 3개월마다')
    t.tab(pg, 'cal')
    assert pg.inner_text('.mt') == '2026년 12월'
    assert days_with_dots(pg) == ['2026-12-20']
    seen = []
    for _ in range(4):
        pg.click('[data-cal="1"]')
        pg.wait_for_timeout(80)
        seen.append((pg.inner_text('.mt'), days_with_dots(pg)))
    assert seen == [('2027년 1월', []), ('2027년 2월', []), ('2027년 3월', ['2027-03-20']), ('2027년 4월', [])], seen
    pg.click('[data-cal="0"]')  # 오늘로
    pg.wait_for_timeout(80)
    assert pg.inner_text('.mt') == '2026년 12월'


def test_tap_day_shows_that_day_and_tap_again_shows_month(t):
    pg = t.page()
    t.save(pg, '12/20 점심')
    t.save(pg, '12/22 회의')
    t.tab(pg, 'cal')
    assert len(t.texts(pg, '.evr')) == 2  # 처음엔 이달 전체
    pg.click('.day[data-day="2026-12-20"]')
    pg.wait_for_timeout(100)
    rows = t.texts(pg, '.evr')
    assert len(rows) == 1 and '점심' in rows[0], rows
    pg.click('.day[data-day="2026-12-20"]')
    pg.wait_for_timeout(100)
    assert len(t.texts(pg, '.evr')) == 2


def test_month_list_dims_past_days_without_scrolling(t):
    pg = t.page()
    for d in range(1, 9):
        t.save(pg, f'12/{d} 지난 일정 {d}')
    for d in range(9, 21):
        t.save(pg, f'12/{d} 다가올 일정 {d}')
    # 12/1~12/8은 '지난 달 날짜'가 아니라 올해 12월로 잡히도록 날짜를 직접 맞춰 둠
    t.set_state(pg, "for (const e of Object.values(S.ev)) e.date = '2026-12-' + String(e.title.match(/\\d+$/)[0]).padStart(2, '0')")
    t.tab(pg, 'cal')
    past = t.texts(pg, '.evr.past')
    future = t.texts(pg, '.evr:not(.past)')
    assert len(past) == 8 and all('지난' in r for r in past), past
    assert len(future) == 12 and all('다가올' in r for r in future), future
    assert pg.locator('.daylab.past').count() == 8
    assert pg.evaluate('window.scrollY') == 0


def test_add_on_day_goes_to_today_then_back_to_calendar(t):
    pg = t.page()
    t.tab(pg, 'cal')
    assert pg.locator('.addday').count() == 0  # 이달 전체 보기에선 버튼 없음
    pg.click('.day[data-day="2026-12-25"]')
    pg.wait_for_timeout(100)
    assert pg.inner_text('.addday') == '+ 일정 추가'
    pg.click('.addday')
    pg.wait_for_timeout(150)
    assert pg.get_attribute('.tabs [data-tab=today]', 'aria-current') == 'page'
    assert pg.input_value('#cmp') == '12월 25일 '
    assert pg.evaluate('document.activeElement.id') == 'cmp'
    pg.keyboard.type('저녁 식사')
    pg.click('[data-act=saveCmp]')
    pg.wait_for_timeout(150)
    assert pg.get_attribute('.tabs [data-tab=cal]', 'aria-current') == 'page'
    rows = t.texts(pg, '.evr')
    assert any('저녁 식사' in r for r in rows), rows
    assert '12월 25일' in pg.inner_text('#view')


def test_add_on_day_follows_changed_date(t):
    pg = t.page()
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-25"]')
    pg.click('.addday')
    pg.wait_for_timeout(150)
    pg.fill('#cmp', '1/15 치과')
    pg.click('[data-act=saveCmp]')
    pg.wait_for_timeout(150)
    assert pg.inner_text('.mt') == '2027년 1월'
    assert any('치과' in r for r in t.texts(pg, '.evr'))


def test_leaving_today_cancels_return_to_calendar(t):
    pg = t.page()
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-25"]')
    pg.click('.addday')
    pg.wait_for_timeout(150)
    t.tab(pg, 'notes')
    t.tab(pg, 'today')
    t.save(pg, '그냥 메모')
    assert pg.get_attribute('.tabs [data-tab=today]', 'aria-current') == 'page'


def test_saving_from_today_stays_on_today(t):
    pg = t.page()
    t.save(pg, '12/20 점심')
    assert pg.get_attribute('.tabs [data-tab=today]', 'aria-current') == 'page'


def test_english_add_on_day_prefill(t):
    pg = t.page(lang='en')
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-27"]')
    pg.click('.addday')
    pg.wait_for_timeout(150)
    assert pg.input_value('#cmp') == 'Dec 27 '


def test_this_week_band_and_past_weeks_dimmed(t):
    pg = t.page()
    t.tab(pg, 'cal')
    tw = pg.evaluate("[...document.querySelectorAll('.day.tw')].map(d => d.dataset.day)")
    assert tw == [f'2026-12-{d:02d}' for d in range(6, 13)], tw  # 12/6(일)~12/12(토)
    pw = pg.evaluate("[...document.querySelectorAll('.day.pw')].map(d => d.dataset.day)")
    assert pw[0] == '2026-11-29' and pw[-1] == '2026-12-05' and len(pw) == 7, pw
    band = pg.locator('.wkband').bounding_box()
    d9 = pg.locator('.day[data-day="2026-12-09"]').bounding_box()
    mid = lambda b: b['y'] + b['height'] / 2
    assert abs(mid(band) - mid(d9)) < 2 and band['height'] < d9['height'] * 1.6, (band, d9)  # 이번 주 한 줄에 (위아래는 그라데이션으로 살짝 넘침)
    fs = pg.evaluate("[getComputedStyle(document.querySelector('.day[data-day=\"2026-12-10\"]')).fontSize, getComputedStyle(document.querySelector('.day[data-day=\"2026-12-17\"] span')).fontWeight, getComputedStyle(document.querySelector('.day[data-day=\"2026-12-10\"] span')).fontWeight]")
    assert fs[0] != '16px' and fs[1] == fs[2], fs  # 이번 주는 글씨만 크게, 굵기는 그대로
    pg.click('[data-cal="1"]')  # 1월: 이번 주가 화면에 없음
    pg.wait_for_timeout(100)
    assert pg.locator('.wkband').count() == 0 and pg.locator('.day.pw').count() == 0


def test_holiday_day_has_no_pill_background(t):
    pg = t.page()
    t.tab(pg, 'cal')
    bg = pg.evaluate("getComputedStyle(document.querySelector('.day[data-day=\"2026-12-25\"]')).backgroundColor")
    assert bg in ('rgba(0, 0, 0, 0)', 'transparent'), bg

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
        pg.wait_for_timeout(450)  # 옆으로 넘어가는 동안 기다림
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
    op = pg.evaluate("getComputedStyle(document.querySelector('.day[data-day=\"2026-12-01\"]')).opacity")
    assert op == '1', op  # 지난 주 날짜도 흐리게 하지 않음
    band = pg.locator('.wkband').bounding_box()
    d9 = pg.locator('.day[data-day="2026-12-09"]').bounding_box()
    mid = lambda b: b['y'] + b['height'] / 2
    assert abs(mid(band) - mid(d9)) < 2 and band['height'] < d9['height'] * 1.6, (band, d9)  # 이번 주 한 줄에 (위아래는 그라데이션으로 살짝 넘침)
    fs = pg.evaluate("[getComputedStyle(document.querySelector('.day[data-day=\"2026-12-10\"]')).fontSize, getComputedStyle(document.querySelector('.day[data-day=\"2026-12-17\"] span')).fontWeight, getComputedStyle(document.querySelector('.day[data-day=\"2026-12-10\"] span')).fontWeight]")
    assert fs[0] != '16px' and fs[1] == fs[2], fs  # 이번 주는 글씨만 크게, 굵기는 그대로
    pg.click('[data-cal="1"]')  # 1월: 이번 주가 화면에 없음
    pg.wait_for_timeout(450)
    assert pg.locator('.wkband').count() == 0 and pg.locator('.day.pw').count() == 0


def test_holiday_day_has_no_pill_background(t):
    pg = t.page()
    t.tab(pg, 'cal')
    bg = pg.evaluate("getComputedStyle(document.querySelector('.day[data-day=\"2026-12-25\"]')).backgroundColor")
    assert bg in ('rgba(0, 0, 0, 0)', 'transparent'), bg


def drag(pg, x0, x1, steps=8, pause=25):
    """날짜 칸 위에서 손가락처럼 천천히 끌기"""
    g = pg.locator('.calpg .grid').first.bounding_box()
    y = g['y'] + g['height'] / 2
    pg.mouse.move(x0, y)
    pg.mouse.down()
    for i in range(1, steps + 1):
        pg.mouse.move(x0 + (x1 - x0) * i / steps, y)
        pg.wait_for_timeout(pause)
    return y


def test_swipe_follows_finger_and_moves_list_with_month(t):
    pg = t.page()
    for x in ['12/10 점심', '1/5 치과 3시']:
        t.save(pg, x)
    t.tab(pg, 'cal')
    drag(pg, 320, 140)
    # 손가락을 떼기 전: 다음 달(일정 목록 포함)이 옆에 따라 들어와 있음
    assert pg.locator('.calpg.nb[data-n="1"] .evr', has_text='치과').count() == 1
    assert pg.evaluate("getComputedStyle(document.querySelector('.caltr')).transform") != 'none'
    pg.mouse.up()
    pg.wait_for_timeout(500)
    assert pg.inner_text('.mt') == '2027년 1월'
    assert pg.locator('.calpg').count() == 1
    assert [r.split(' | ')[-1] for r in t.texts(pg, '.evr')] == ['치과']
    assert pg.locator('.wds .wd').count() == 7  # 요일 줄은 제목과 함께 그대로


def test_swipe_right_goes_back_and_short_slow_drag_snaps_back(t):
    pg = t.page()
    t.tab(pg, 'cal')
    drag(pg, 80, 300)
    pg.mouse.up()
    pg.wait_for_timeout(500)
    assert pg.inner_text('.mt') == '2026년 11월'
    drag(pg, 200, 160, steps=4, pause=80)  # 천천히 조금만 → 제자리
    pg.mouse.up()
    pg.wait_for_timeout(500)
    assert pg.inner_text('.mt') == '2026년 11월'
    assert pg.locator('.calpg').count() == 1
    assert pg.evaluate("document.querySelector('.caltr').style.transform") in ('translateX(0px)', '')


def test_vertical_drag_does_not_change_month_and_tap_after_swipe_is_ignored(t):
    pg = t.page()
    t.tab(pg, 'cal')
    g = pg.locator('.calpg .grid').first.bounding_box()
    pg.mouse.move(200, g['y'] + 40)
    pg.mouse.down()
    for dy in range(10, 160, 15):
        pg.mouse.move(203, g['y'] + 40 + dy)
        pg.wait_for_timeout(15)
    pg.mouse.up()
    pg.wait_for_timeout(300)
    assert pg.inner_text('.mt') == '2026년 12월' and pg.locator('.calpg.nb').count() == 0
    # 밀어서 넘긴 손가락이 날짜 위에서 떨어져도 그 날짜가 눌리지 않음
    drag(pg, 330, 120)
    pg.mouse.up()
    pg.wait_for_timeout(500)
    assert pg.get_attribute('[data-cal=all]', 'aria-pressed') == 'true'  # 날짜 하나만 보기로 바뀌지 않음


def test_arrow_slides_and_title_changes_right_away(t):
    pg = t.page()
    t.save(pg, '1/5 치과 3시')
    t.tab(pg, 'cal')
    pg.click('[data-cal="1"]')
    pg.wait_for_timeout(50)
    assert pg.inner_text('.mt') == '2027년 1월'  # 제목은 바로
    pg.wait_for_timeout(450)
    assert pg.locator('.calpg').count() == 1 and [r.split(' | ')[-1] for r in t.texts(pg, '.evr')] == ['치과']


def test_today_selected_shows_one_mark(t):
    pg = t.page()
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-09"]')
    pg.wait_for_timeout(100)
    st = pg.evaluate("(() => { const d = document.querySelector('.day[data-day=\"2026-12-09\"]'); return [d.className.includes('sel'), getComputedStyle(d).backgroundColor, getComputedStyle(d.querySelector('span')).backgroundColor]; })()")
    assert st[0] and st[1] in ('rgba(0, 0, 0, 0)', 'transparent'), st  # 고른 상자 없이
    assert st[2] == 'rgb(236, 79, 42)', st  # 동그라미만 주황으로


def test_day_rolls_over_after_midnight(t):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    pg = t.page(now=datetime(2026, 12, 9, 23, 58, tzinfo=ZoneInfo('America/New_York')))
    t.save(pg, '내일 3시 치과')
    assert [r.split(' | ')[-1] for r in t.texts(pg, '.tdev .evr')] == ['치과']  # 내일 일정도 일주일 목록에 보여요
    assert '내일' in pg.inner_text('.tdev')
    t.tab(pg, 'cal')
    assert pg.evaluate("document.querySelector('.day.today').dataset.day") == '2026-12-09'
    pg.clock.fast_forward('03:00')  # 켜 둔 채로 자정을 넘김
    pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelector('.day.today').dataset.day") == '2026-12-10'
    t.tab(pg, 'today')
    assert [r.split(' | ')[-1] for r in t.texts(pg, '.tdev .evr')] == ['치과']
    assert '오늘' in pg.inner_text('.tdev')  # 자정이 지나면 '내일'이 '오늘'이 돼요


def test_range_starting_today_is_not_drawn_as_second_circle(t):
    # 오늘 시작하는 여러 날 일정의 막대 끝이 '오늘' 동그라미 모양으로 그려지던 버그
    pg = t.page()
    t.save(pg, '12/9~12/11 여행')
    t.tab(pg, 'cal')
    spans = pg.evaluate("[...document.querySelectorAll('.day[data-day=\"2026-12-09\"] span')].map(s => [s.className, getComputedStyle(s).borderRadius, s.getBoundingClientRect().width])")
    circles = [s for s in spans if s[1] == '999px']
    assert len(circles) == 1 and circles[0][0] == 'dnum', spans
    assert any(s[0].startswith('ln') and s[1] == '0px' for s in spans), spans  # 막대는 막대 모양 그대로


def test_past_events_dim_in_calendar(t):
    # 달력에서도 지난 날짜의 일정은 오늘 화면처럼 흐리게
    pg = t.page()
    t.save(pg, '12/5 3시 지난 약속')
    t.save(pg, '12/20 3시 다음 약속')
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-05"]'); pg.wait_for_timeout(150)
    assert pg.locator('.upc .evr.past').count() == 1
    pg.click('.day[data-day="2026-12-20"]'); pg.wait_for_timeout(150)
    assert pg.locator('.upc .evr.past').count() == 0


def test_month_list_puts_past_last(t):
    # 달력 이달 목록: 오늘·앞으로 먼저, 지난 날은 맨 뒤로
    pg = t.page()
    t.save(pg, '12/5 3시 지난 약속')
    t.save(pg, '12/20 3시 다음 약속')
    t.save(pg, '12/15 3시 가까운 약속')
    t.tab(pg, 'cal')
    rows = t.texts(pg, '.upc .evr')
    order = [next(k for k in ['지난', '다음', '가까운'] if k in r) for r in rows]
    assert order == ['가까운', '다음', '지난'], rows
    labs = t.texts(pg, '.upc .daylab')
    assert '5' in labs[-1], labs


def test_month_title_size(t):
    pg = t.page()
    t.save(pg, '12/15 3시 약속')
    t.tab(pg, 'cal')
    assert pg.evaluate("getComputedStyle(document.querySelector('.cal-h b')).fontSize") == '25px'
    pg.screenshot(path='/tmp/calh.png', clip={'x': 0, 'y': 0, 'width': 390, 'height': 330})


def test_no_add_button_on_past_day(t):
    # 지난 날짜에는 '+ 일정 추가'가 없어요 (오늘·앞으로만)
    pg = t.page()
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-09"]'); pg.wait_for_timeout(150)
    assert pg.locator('[data-act=addDay]').count() == 1  # 오늘
    pg.click('.day[data-day="2026-12-08"]'); pg.wait_for_timeout(150)
    assert pg.locator('[data-act=addDay]').count() == 0
    pg.click('.day[data-day="2026-12-10"]'); pg.wait_for_timeout(150)
    assert pg.locator('[data-act=addDay]').count() == 1

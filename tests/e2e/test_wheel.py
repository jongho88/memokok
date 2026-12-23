# 일정 날짜·시간 바퀴: 돌려서 고르기, 길이 버튼, 완료·취소, 끝 날짜


def spin(pg, col, steps):
    """바퀴 한 줄(col: d, ap, h12, mi)을 steps칸 돌려요 (+ 아래로, - 위로)"""
    pg.evaluate(f"""() => {{ const c = document.querySelector('.wc[data-wk="{col}"]'); c.scrollTop += {steps} * 40; }}""")
    pg.wait_for_timeout(150)


def open_wheel(t, pg, note_text, which='start'):
    t.open_note(pg, note_text)
    pg.click(f'[data-act=whOpen][data-which={which}]')
    pg.wait_for_timeout(200)


def picked(pg):
    return pg.evaluate("[...document.querySelectorAll('.wc')].map(c => c.dataset.wk + '=' + c.querySelector('.wi.on').dataset.wv)")


def test_wheel_opens_on_current_values(t):
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속')
    open_wheel(t, pg, '점심')
    assert picked(pg) == ['d=2026-12-20', 'ap=1', 'h12=3', 'mi=0']
    assert pg.inner_text('#whPrev') == '12/20(일) · 오후 3:00'


def test_spin_date_moves_event_and_rewrites_note(t):
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속')
    open_wheel(t, pg, '점심')
    spin(pg, 'd', 5)
    assert pg.inner_text('#whPrev') == '12/25(금) · 오후 3:00'  # 고르는 동안 바로 보여 줌
    assert t.state(pg)['notes'][0]['text'].startswith('12/20')  # 완료 전엔 그대로
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    s = t.state(pg)
    assert s['notes'][0]['text'] == '12/25 3시 점심 약속'
    assert [(e['date'], e['time']) for e in s['ev'].values()] == [('2026-12-25', '15:00')]
    assert '메모 글도 고쳤어요' in pg.inner_text('#toast')
    assert pg.locator('.whp').count() == 0


def test_spin_time_and_pick_length(t):
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속')
    open_wheel(t, pg, '점심')
    spin(pg, 'ap', -1)   # 오후 → 오전
    spin(pg, 'h12', 7)   # 3 → 10
    spin(pg, 'mi', 6)    # 00 → 30
    pg.click('[data-act=whDur][data-v="60"]')
    assert pg.inner_text('#whPrev') == '12/20(일) · 오전 10:30 – 오전 11:30'
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    e = list(t.state(pg)['ev'].values())[0]
    assert (e['date'], e['time'], e['endTime']) == ('2026-12-20', '10:30', '11:30'), e
    assert t.state(pg)['notes'][0]['text'] == '12/20 10시 30분 점심 약속'  # 메모 글의 시간도 같이
    assert pg.inner_text('[data-act=whOpen][data-which=start]') == '12/20(일) · 오전 10:30 – 오전 11:30'


def test_cancel_changes_nothing(t):
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속')
    open_wheel(t, pg, '점심')
    spin(pg, 'd', 3)
    spin(pg, 'h12', 2)
    pg.click('[data-act=whCancel]')
    pg.wait_for_timeout(150)
    e = list(t.state(pg)['ev'].values())[0]
    assert (e['date'], e['time']) == ('2026-12-20', '15:00')
    assert pg.locator('.whp').count() == 0


def test_tap_item_selects_it(t):
    pg = t.page()
    t.save(pg, '12/20 점심')
    open_wheel(t, pg, '점심')
    assert pg.locator('.wc').count() == 4  # 종일 일정도 시간 칸이 있어요 (맨 위가 '종일')
    assert pg.inner_text('.wc[data-wk=ap] .wi.on') == '종일'
    pg.locator('.wc[data-wk=d] .wi[data-wv="2026-12-22"]').click()
    pg.wait_for_timeout(600)
    assert 'd=2026-12-22' in picked(pg) and 'ap=x' in picked(pg)
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    assert t.state(pg)['notes'][0]['text'] == '12/22 점심'


def test_end_date_makes_range_and_can_be_cleared(t):
    pg = t.page()
    t.save(pg, '12/20 여행')
    open_wheel(t, pg, '여행', 'end')
    spin(pg, 'd', 3)
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    e = list(t.state(pg)['ev'].values())[0]
    assert (e['date'], e['end']) == ('2026-12-20', '2026-12-23'), e
    pg.click('[data-act=whOpen][data-which=end]')
    pg.wait_for_timeout(150)
    spin(pg, 'd', -5)  # 시작보다 앞 → 안 됨
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    assert '끝이 시작보다 빨라요' in pg.inner_text('#toast')
    pg.click('[data-act=whNoEnd]')
    pg.wait_for_timeout(150)
    assert list(t.state(pg)['ev'].values())[0]['end'] is None


def test_english_column_order(t):
    pg = t.page(lang='en')
    t.save(pg, 'Dec 20 3pm lunch')
    open_wheel(t, pg, 'lunch')
    assert picked(pg) == ['d=2026-12-20', 'h12=3', 'mi=0', 'ap=1']
    assert pg.inner_text('#whPrev') == 'Sun 12/20 · 3:00 PM'


def test_two_columns_moved_at_once_both_apply(t):
    # 바퀴 두 줄이 같은 순간에 움직여도 둘 다 반영돼야 해요 (v1.10.0 버그)
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속')
    open_wheel(t, pg, '점심')
    pg.evaluate("() => { const q = k => document.querySelector(`.wc[data-wk=${k}]`); q('d').scrollTop += 5 * 40; q('h12').scrollTop += 2 * 40; }")
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    s = t.state(pg)
    assert s['notes'][0]['text'] == '12/25 5시 점심 약속'
    assert [(e['date'], e['time']) for e in s['ev'].values()] == [('2026-12-25', '17:00')]
    assert '메모 글도 고쳤어요' in pg.inner_text('#toast')


def test_allday_switch_updates_note_time(t):
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속')
    t.open_note(pg, '점심')
    pg.click('[data-act=allday]')
    pg.wait_for_timeout(150)
    s = t.state(pg)
    assert s['notes'][0]['text'] == '12/20 점심 약속'
    assert [e['time'] for e in s['ev'].values()] == [None]
    pg.click('[data-act=allday]')  # 다시 시간 있는 일정으로 → 오전 9시
    pg.wait_for_timeout(150)
    s = t.state(pg)
    assert s['notes'][0]['text'] == '12/20 오전 9시 점심 약속'
    assert [e['time'] for e in s['ev'].values()] == ['09:00']


def test_relative_date_time_only_change_rewrites_time(t):
    pg = t.page()
    t.save(pg, '내일 3시 치과')
    open_wheel(t, pg, '치과')
    spin(pg, 'h12', 1)
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(150)
    assert t.state(pg)['notes'][0]['text'] == '12/10(목) 4시 치과'  # 내일 → 저장할 때 날짜로


def test_tick_sound_once_per_step(t):
    pg = t.page()
    # 소리 만드는 횟수를 셈 (실제 소리는 안 들어도 됨)
    pg.add_init_script("""(() => { const A = window.AudioContext; window.__ticks = 0;
      window.AudioContext = class extends A { createOscillator() { window.__ticks++; return super.createOscillator(); } }; })()""")
    pg.reload()
    pg.wait_for_selector('.tabs [data-tab=today][aria-current=page]')
    t.save(pg, '12/20 3시 점심 약속')
    open_wheel(t, pg, '점심')
    pg.wait_for_timeout(200)
    assert pg.evaluate('window.__ticks') == 0  # 열 때는 소리 없음
    for _ in range(3):
        spin(pg, 'h12', 1)
    assert pg.evaluate('window.__ticks') == 3, pg.evaluate('window.__ticks')
    pg.click('[data-act=whCancel]')

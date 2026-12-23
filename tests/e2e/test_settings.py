# 설정: 내보내기, 휴지통, 초기화(펼침 메뉴)


def test_export_ics_has_repeats(t):
    pg = t.page()
    for x in ['3개월마다 에어필터 12월 20일', '이번주 목 금 토 친구 방문', '2주마다 청소 12월 9일']:
        t.save(pg, x)
    t.settings(pg)
    pg.click('[data-act=expIcs]')
    pg.wait_for_timeout(200)
    lines = [l for l in pg.input_value('#expTx').split('\n') if l.startswith(('RRULE', 'DTSTART', 'SUMMARY'))]
    assert lines == ['SUMMARY:에어필터', 'DTSTART;VALUE=DATE:20261220', 'RRULE:FREQ=MONTHLY;INTERVAL=3',
                     'SUMMARY:친구 방문', 'DTSTART;VALUE=DATE:20261210',
                     'SUMMARY:청소', 'DTSTART;VALUE=DATE:20261209', 'RRULE:FREQ=WEEKLY;INTERVAL=2'], lines


def test_trash_shows_8_then_more(t):
    pg = t.page()
    for i in range(12):
        t.save(pg, f'휴지통 테스트 {i}')
    t.set_state(pg, "S.notes.forEach((n, i) => { n.del = Date.now() - i * 1000; })")
    t.settings(pg)
    trash = pg.locator('.set', has_text='휴지통')
    assert trash.locator('[data-restore]').count() == 8
    assert pg.inner_text('[data-act=trashMore]') == '더 보기 (4개 더)'
    pg.click('[data-act=trashMore]')
    pg.wait_for_timeout(100)
    assert trash.locator('[data-restore]').count() == 12
    assert pg.locator('[data-act=trashMore]').count() == 0
    pg.locator('[data-restore]').first.click()
    pg.wait_for_timeout(100)
    assert sum(1 for n in t.state(pg)['notes'] if n['del'] is None) == 1


def test_reset_is_folded_and_confirm_times_out(t):
    pg = t.page()
    t.save(pg, '12/20 점심')
    t.settings(pg)
    assert pg.locator('[data-act=wipe]').count() == 0 and pg.locator('[data-act=delAcct]').count() == 0
    pg.click('[data-act=resetTgl]')
    pg.wait_for_timeout(100)
    assert pg.get_attribute('[data-act=resetTgl]', 'aria-expanded') == 'true'
    assert '모든 기기에서' in pg.inner_text('.set:has([data-act=resetTgl])')
    assert pg.locator('[data-act=delAcct]').count() == 1  # 로그인 상태라 계정 삭제도 보임
    pg.click('[data-act=wipe]')
    assert pg.inner_text('[data-act=wipe]') == '정말 모두 지울까요?'
    pg.wait_for_timeout(4300)
    assert pg.inner_text('[data-act=wipe]') == '모두 지우기'
    assert len(t.state(pg)['notes']) == 1
    pg.click('[data-act=delAcct]')
    assert pg.inner_text('[data-act=delAcct]') == '메모와 계정을 모두 지울까요?'
    pg.wait_for_timeout(4300)
    assert pg.inner_text('[data-act=delAcct]') == '계정 삭제'


def test_wipe_with_two_taps(t):
    pg = t.page()
    t.save(pg, '12/20 점심')
    t.settings(pg)
    pg.click('[data-act=resetTgl]')
    pg.click('[data-act=wipe]')
    pg.click('[data-act=wipe]')
    pg.wait_for_timeout(150)
    s = t.state(pg)
    assert s['notes'] == [] and s['ev'] == {}, s
    t.settings(pg)
    assert pg.locator('[data-act=wipe]').count() == 0  # 다시 열면 접혀 있음


def test_share_button_text(t):
    pg = t.page()
    t.settings(pg)
    assert '카톡으로 보내기' in pg.inner_text('#sheet')


def test_help_matches_current_features(t):
    pg = t.page()
    t.settings(pg)
    h = pg.inner_text('.set.help')
    assert '#교회' not in h and '@민수' not in h  # 없앤 기능
    assert '중요' in h and '일정 보내기' in h and '고정' in h
    pg.locator('.set.help').screenshot(path='/home/claude/prev/help.png')


def test_no_theme_setting_always_white(t):
    pg = t.page()
    pg.emulate_media(color_scheme='dark')
    pg.reload(); pg.wait_for_timeout(300)
    bg = pg.eval_on_selector('body', 'e => getComputedStyle(e).backgroundColor')
    assert bg == 'rgb(255, 255, 255)', bg
    t.settings(pg)
    assert '화면 테마' not in pg.inner_text('#sheet') and pg.locator('#sheet [data-skin]').count() == 0

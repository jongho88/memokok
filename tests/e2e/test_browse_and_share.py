# 모음(사람·태그) 화면, 테마, 일정 공유 (가짜 클라우드로 흉내)


def test_create_invite_and_leave_space(t):
    pg = t.page()
    t.settings(pg)
    pg.fill('#spName', '우리 가족')
    pg.click('[data-act=spCreate]')
    pg.wait_for_timeout(200)
    assert '종호' in pg.inner_text('.mems')
    t.close_sheet(pg)
    t.tab(pg, 'today')
    assert pg.locator('[data-act=cmpShare]').count() == 1  # 공간이 생기면 입력창에 공유 버튼
    assert pg.evaluate("localStorage.getItem('memokok.sp')") == '1'  # 다음에 열 때 바로 보이게 기억
    t.settings(pg)
    pg.click('[data-act=spInvite]')
    pg.wait_for_timeout(200)
    assert '#join-CODE' in pg.input_value('#invTx')
    pg.click('[data-act=dlgClose]')
    pg.click('[data-act=spLeave]')
    pg.click('[data-act=spLeave]')
    pg.wait_for_timeout(200)
    assert pg.locator('[data-act=spCreate]').count() == 1
    assert pg.evaluate("localStorage.getItem('memokok.sp')") is None
    t.close_sheet(pg)
    t.tab(pg, 'today')
    assert pg.locator('[data-act=cmpShare]').count() == 1  # 공간이 없어도 공유(보내기) 버튼은 있어요


def test_join_by_link_then_get_kicked(t):
    pg = t.page('/#join-SEEDCODE')
    pg.wait_for_timeout(300)
    assert not pg.is_hidden('#dlg') and '아내 공간' in pg.inner_text('#dlgIn')
    pg.click('[data-act=joinYes]')
    pg.wait_for_timeout(300)
    assert pg.is_hidden('#dlg')
    t.settings(pg)
    assert '아내' in pg.inner_text('.mems')
    pg.evaluate("() => window.__fakeCloudDebug.kick('s-seed', 'test-u1')")
    pg.wait_for_timeout(200)
    assert '일정 공유에서 나왔어요' in pg.inner_text('#toast')
    assert pg.locator('[data-act=spCreate]').count() == 1





def test_shared_mark_is_small_blue_initial(t):
    # 공유 표시: '공유' 글자 칩 대신, 제목 앞 파란 동그라미에 쓴 사람 첫 글자
    pg = t.page()
    t.settings(pg); pg.click('[data-act=spCreate]'); pg.wait_for_timeout(200); t.close_sheet(pg)
    t.tab(pg, 'today')
    pg.click('[data-act=cmpShare]')
    t.save(pg, '오늘 오후 3시 장보기')
    assert pg.locator('.chip.shc').count() == 0
    assert pg.inner_text('.evr .ttl .shdot') == '종'
    assert pg.eval_on_selector('.evr .ttl .shdot', 'e => getComputedStyle(e).fontSize') == '10px'  # 시간 글씨 크기를 받지 않음
    t.tab(pg, 'cal'); pg.click('[data-act=calAll]') if pg.locator('[data-act=calAll]').count() else None
    pg.wait_for_timeout(100); pg.screenshot(path='/home/claude/prev/cal-share.png', full_page=True); t.tab(pg, 'today')
    t.tab(pg, 'notes')
    row = pg.locator('.note', has_text='장보기')
    assert row.locator('.mk .m1 .shdot').inner_text() == '종' and row.locator('.ndot').count() == 0  # 왼쪽 표시 칸의 점 자리
    assert '공유' not in row.inner_text()
    pg.screenshot(path='/home/claude/prev/share-dot.png')

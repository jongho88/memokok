# 모음(사람·태그) 화면, 테마, 일정 공유 (가짜 클라우드로 흉내)


def test_person_page_lists_notes(t):
    # 사람·분류 페이지에는 '다가오는 일정' 없이 메모만
    pg = t.page()
    t.save(pg, '12/20일 주일 식사 약속 @김주형 @정성우')
    t.tab(pg, 'per')
    pg.click('[data-per="김주형"]')
    pg.wait_for_timeout(200)
    txt = pg.inner_text('#sheet')
    assert '@김주형' in txt and '주일 식사 약속' in txt and '다가오는 일정' not in txt, txt
    assert pg.locator('#sheet .note').count() == 1


def test_dark_mode_browse_renders(t):
    for scheme in ['light', 'dark']:
        pg = t.page(scheme=scheme)
        for x in ['12/20 식사 @김주형 #교회', '[ ] 장보기 #집']:
            t.save(pg, x)
        t.tab(pg, 'col')
        c = pg.evaluate("[getComputedStyle(document.querySelector('.tagcloud button')).color, getComputedStyle(document.body).backgroundColor]")
        assert c[0] != c[1], (scheme, c)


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
    assert pg.locator('[data-act=cmpShare]').count() == 0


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


def test_shared_tag_marks_note_shared(t):
    pg = t.page()
    t.settings(pg)
    pg.click('[data-act=spCreate]')
    pg.wait_for_timeout(200)
    t.close_sheet(pg)
    t.save(pg, '12/24 가족 저녁 #우리')
    t.save(pg, '12/24 혼자 볼 메모')
    shared = {n['text']: bool(n.get('shared')) for n in t.state(pg)['notes']}
    assert shared == {'12/24 가족 저녁 #우리': True, '12/24 혼자 볼 메모': False}, shared

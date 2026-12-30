# 오늘 화면: 입력창, 저장, 할 일, 편집·삭제·되돌리기


def test_typing_shows_chips_and_saving_adds_event(t):
    pg = t.page()
    pg.fill('#cmp', '12/20 점심 약속')
    pg.wait_for_timeout(100)
    chips = pg.inner_text('#cmpChips')
    assert '일정' in chips and '12/20' in chips, chips
    pg.click('[data-act=saveCmp]')
    pg.wait_for_timeout(150)
    assert pg.input_value('#cmp') == ''
    assert '일정 추가: 12/20' in pg.inner_text('#toast')
    ev = list(t.state(pg)['ev'].values())
    assert [(e['date'], e['title']) for e in ev] == [('2026-12-20', '점심 약속')], ev


def test_ctrl_enter_saves(t):
    pg = t.page()
    pg.fill('#cmp', '그냥 메모 하나')
    pg.keyboard.press('Control+Enter')
    pg.wait_for_timeout(150)
    assert [n['text'] for n in t.state(pg)['notes']] == ['그냥 메모 하나']
    assert '메모를 저장했어요' in pg.inner_text('#toast')


def test_undo_event_from_toast_keeps_note(t):
    pg = t.page()
    t.save(pg, '내일 3시 치과')
    pg.click('#toast button')
    pg.wait_for_timeout(150)
    s = t.state(pg)
    assert len(s['notes']) == 1 and s['ev'] == {}, s


def test_todo_order_same_regardless_of_storage_order(t):
    # 아이폰과 맥에서 저장 순서가 달라도 할 일·일정 순서는 같아야 해요
    pg = t.page()
    for x in ['[ ] 첫 번째 할 일', '[ ] 두 번째 할 일\n[ ] 두 번째 메모의 둘째 줄', '오늘 오후 7시 저녁 A', '오늘 오후 7시 저녁 B', '[ ] 세 번째 할 일']:
        t.save(pg, x)
        pg.wait_for_timeout(30)
    order = lambda: (t.texts(pg, '.todo .tx'), [e.inner_text().split('\n')[-1] for e in pg.locator('.evr .ttl').all()])
    a = order()
    assert a[0] == ['세 번째 할 일', '두 번째 할 일', '두 번째 메모의 둘째 줄', '첫 번째 할 일'], a
    assert a[1] == ['저녁 A', '저녁 B'], a
    t.set_state(pg, "S.notes.reverse(); const ev = {}; for (const id of Object.keys(S.ev).reverse()) ev[id] = S.ev[id]; S.ev = ev")
    assert order() == a


def test_edit_to_todo_then_trash_and_undo(t):
    pg = t.page()
    t.save(pg, '내일 3시 치과')
    t.open_note(pg, '치과')
    pg.click('#edg')
    pg.fill('#ed', '[ ] 내일 3시 치과 예약 전화')
    pg.click('[data-act=saveEdit]')
    pg.wait_for_timeout(150)
    t.close_sheet(pg)
    assert '치과 예약 전화' in pg.inner_text('#view .note'), pg.inner_text('#view')
    t.tab(pg, 'today')
    assert t.texts(pg, '.todo .tx') == ['치과 예약 전화']
    assert pg.locator('.evr').count() == 0  # 할 일로 바뀌면 일정에서 빠짐
    t.open_note(pg, '치과')
    pg.click('[data-act=trash]')
    assert '삭제할까요' in pg.inner_text('[data-act=trash]')
    pg.click('[data-act=trash]')
    pg.wait_for_timeout(150)
    assert pg.locator('#view .note').count() == 0
    pg.click('#toast button')
    pg.wait_for_timeout(150)
    assert pg.locator('#view .note').count() == 1


def test_trash_confirm_resets_after_4s(t):
    pg = t.page()
    t.save(pg, '지울까 말까')
    t.open_note(pg, '지울까')
    pg.click('[data-act=trash]')
    pg.wait_for_timeout(4300)
    assert pg.locator('[data-act=trash] svg').count() == 1  # 다시 휴지통 아이콘
    pg.click('[data-act=trash]')  # 다시 첫 번째 누름 → 아직 안 지워짐
    pg.wait_for_timeout(100)
    assert t.state(pg)['notes'][0]['del'] is None


def test_note_opens_as_sheet_with_plain_icons(t):
    pg = t.page()
    t.save(pg, '시트 모양 확인')
    t.open_note(pg, '시트 모양')
    assert 'nsheet' in pg.get_attribute('#sheet', 'class')
    assert pg.locator('#sheet .ntop .grab').count() == 1 and pg.locator('#sheet .backb').count() == 0
    assert pg.locator('#sheet .tb.done').count() == 0  # 완료 버튼 없음 (손잡이를 누르거나 끌어내려 닫기)
    assert pg.eval_on_selector('#sheet [data-act=pin]', 'e => getComputedStyle(e).borderTopWidth') == '0px'
    assert pg.eval_on_selector('#sheet [data-act=trash]', 'e => getComputedStyle(e).color') == pg.eval_on_selector('body', 'e => getComputedStyle(e).color')  # 휴지통은 글자색(검정)
    pg.click('[data-act=pin]'); pg.wait_for_timeout(100)
    assert pg.get_attribute('[data-act=pin]', 'aria-pressed') == 'true' and pg.inner_text('#sheet [data-act=pin]') == '고정'
    ord_ = pg.eval_on_selector_all('#sheet .ntop .tb', 'bs => bs.map(b => b.dataset.act)')
    assert ord_ == ['pin', 'trash'], ord_  # 왼쪽(공유 옆)에 고정, 오른쪽에 휴지통
    pg.wait_for_timeout(300); pg.screenshot(path='/home/claude/prev/note-sheet.png')
    pg.click('[data-act=pin]'); pg.wait_for_timeout(100)
    assert pg.get_attribute('[data-act=pin]', 'aria-pressed') == 'false'
    t.close_sheet(pg); pg.wait_for_timeout(250)
    assert pg.is_hidden('#sheet')


def test_first_run_shows_examples_instead_of_empty_boxes(t):
    # 처음 쓰는 사람: 빈 상자 4개 대신 예시 카드. 예시를 누르면 입력창에 들어감
    pg = t.page()
    t.blur(pg)
    assert pg.locator('.welcome').count() == 1
    assert pg.locator('#view .empty').count() == 0
    assert '0개' not in pg.inner_text('#view')
    pg.locator('.wex button').first.click()
    assert pg.input_value('#cmp') == '내일 3시 치과'
    assert '내일' in pg.inner_text('#cmpChips')


def test_quick_row_in_composer(t):
    # 빠른 입력 줄(할 일·분류·사람)은 입력창 안에 고정, 키보드 위 바는 없음
    pg = t.page()
    assert pg.locator('.composer .qrow button').count() == 1  # #분류·@사람 버튼은 없앴어요
    pg.click('.composer [data-q=chk]')
    assert pg.input_value('#cmp') == '☐ '  # 진짜 네모 글자
    pg.type('#cmp', '우유')
    assert pg.input_value('#cmp') == '☐ 우유'
    assert pg.evaluate("document.activeElement.id") == 'cmp'
    assert pg.locator('#qbar').count() == 0
    pg.click('[data-act=saveCmp]'); pg.wait_for_timeout(150)
    assert t.texts(pg, '.todo .tx') == ['우유']
    pg.click('.todo .cb'); pg.wait_for_timeout(100); pg.click('.todo .okb'); pg.wait_for_timeout(100)
    assert t.state(pg)['notes'][0]['text'] == '☑ 우유'  # 체크하면 ☑


def test_composer_chip_wheel_rewrites_text(t):
    # 입력창 일정 칩을 누르면 바퀴가 뜨고, 날짜를 하루 미루면 글도 '12/12'로 바뀜
    pg = t.page()
    pg.fill('#cmp', '금요일 7시 교회 모임')
    pg.click('[data-act=cmpWheel]')
    pg.wait_for_timeout(300)
    assert pg.is_visible('#cmpWheel .whp')
    pg.evaluate("document.querySelector('#cmpWheel .wc').scrollTop += 40")
    pg.wait_for_timeout(300)
    pg.click('#cmpWheel [data-act=whDone]')
    assert pg.input_value('#cmp') == '12/12 7시 교회 모임'
    assert pg.is_hidden('#cmpWheel')
    pg.click('[data-act=saveCmp]')
    ev = [e for e in t.state(pg)['ev'].values() if e['title'].startswith('교회')]
    assert ev and ev[0]['date'] == '2026-12-12' and ev[0]['time'] == '19:00'


def test_fab_goes_to_composer(t):
    # 떠다니는 + 버튼: 오늘·메모 화면에 있고 누르면 오늘 입력창으로 (달력에는 없음)
    pg = t.page()
    t.save(pg, '아무 메모')
    t.tab(pg, 'notes')
    assert pg.is_visible('#fab')
    pg.click('#fab'); pg.wait_for_timeout(200)
    assert pg.get_attribute('.tabs [data-tab=today]', 'aria-current') == 'page'
    assert pg.evaluate('document.activeElement.id') == 'cmp'  # 메모 화면의 + 도 오늘 입력창으로
    t.tab(pg, 'today')
    pg.click('#fab'); pg.wait_for_timeout(200)
    assert pg.evaluate('document.activeElement.id') == 'cmp'
    t.tab(pg, 'cal')
    assert not pg.is_visible('#fab')


def test_edit_draft_survives_remote_sync(t):
    # 메모를 고치는 중에 서버 동기화로 화면이 다시 그려져도 쓰던 글이 원래대로 돌아가면 안 돼요
    pg = t.page()
    t.save(pg, '우유 사기')
    t.tab(pg, 'notes'); pg.click('[data-note]'); pg.wait_for_timeout(200)
    pg.click('#edg'); pg.wait_for_timeout(200)
    pg.click('#ed'); pg.keyboard.type(' 두 개')
    pg.evaluate("window.__remote([{type:'added', id:'other1', data:{rev: 5, note:{id:'other1', text:'다른 기기 메모', c: Date.now(), u: Date.now(), del:null, ign:[], acc:[], rev:5}, ev:[]}}])")
    pg.wait_for_timeout(200)
    assert pg.input_value('#ed') == '우유 사기 두 개'
    pg.keyboard.type('!')
    assert pg.input_value('#ed') == '우유 사기 두 개!'


def test_tap_note_text_to_edit(t):
    # 메모 글을 누르면 바로 수정 화면이 돼요 (체크박스는 체크만)
    pg = t.page()
    t.save(pg, '병원 가기\n[ ] 약 받기')
    t.tab(pg, 'notes'); pg.click('[data-note]'); pg.wait_for_timeout(200)
    pg.click('#sheet .nbody .cb'); pg.wait_for_timeout(200)
    assert not pg.query_selector('#ed')
    pg.click('#edg'); pg.wait_for_timeout(200)
    assert pg.query_selector('#ed')


def test_inline_edit_share_button_and_back_saves(t):
    # 메모 화면: 공유 버튼은 위 줄에, 글은 그 자리에서 고치고 뒤로 가면 저장돼요
    pg = t.page()
    t.settings(pg); pg.fill('#spName', '우리 가족'); pg.click('[data-act=spCreate]'); pg.wait_for_timeout(200); t.close_sheet(pg)
    t.save(pg, '병원 가기')
    t.tab(pg, 'notes'); pg.click('[data-note]'); pg.wait_for_timeout(200)
    assert pg.locator('#sheet .ntop [data-act=noteShare]').count() == 1
    assert pg.eval_on_selector('#sheet [data-act=noteShare]', 'e => getComputedStyle(e).borderTopWidth') == '0px'  # 테두리 없음
    assert pg.locator('#sheet [data-act=noteShare] i').count() == 1  # 원래 스위치 모양 그대로
    pg.screenshot(path='/home/claude/prev/note-sheet-share.png')
    assert pg.locator('#sheet').count() == 1  # 수정 버튼 없이 글 자체(투명 입력칸)
    pg.click('#edg'); pg.wait_for_timeout(200)
    pg.screenshot(path='/tmp/inline-edit.png')
    pg.click('#ed'); pg.keyboard.press('End'); pg.keyboard.type(' 오후')
    pg.click('#sheet [data-act=saveEdit]'); pg.wait_for_timeout(200)
    assert any(n['text'] == '병원 가기 오후' for n in t.state(pg)['notes'])


def test_allday_wheel_can_pick_time(t):
    # 종일 일정도 바퀴에 시간 칸이 있고, '종일'에서 오후로 돌리면 시간이 생겨요
    pg = t.page()
    t.save(pg, '12/20 교회 바자회')
    t.tab(pg, 'notes'); pg.click('[data-note]'); pg.wait_for_timeout(200)
    pg.click('[data-act=whOpen]'); pg.wait_for_timeout(300)
    assert pg.locator('.whp .wc').count() == 4
    assert pg.inner_text('.wc[data-wk=ap] .wi.on') == '종일'
    pg.evaluate("(()=>{const c=document.querySelector('.wc[data-wk=ap]'); c.scrollTop=2*40; c.dispatchEvent(new Event('scroll'))})()")
    pg.wait_for_timeout(300)
    pg.click('[data-act=whDone]'); pg.wait_for_timeout(300)
    ev = list(t.state(pg)['ev'].values())
    assert ev[0]['time'] and ev[0]['time'] >= '12:00', ev


def test_composer_grows_with_text(t):
    # 오늘 입력창은 글이 길어지면 같이 늘어나고(안쪽에 숨은 줄 없음), 저장하면 다시 작아져요
    pg = t.page()
    h0 = pg.evaluate("document.querySelector('#cmp').clientHeight")
    pg.click('#cmp'); pg.keyboard.type('\n'.join(f'{i}번째 줄' for i in range(10)))
    pg.wait_for_timeout(100)
    sh, ch = pg.evaluate("(t=>[t.scrollHeight,t.clientHeight])(document.querySelector('#cmp'))")
    assert ch > h0 and sh <= ch + 1
    pg.click('[data-act=saveCmp]'); pg.wait_for_timeout(200)
    assert pg.evaluate("document.querySelector('#cmp').clientHeight") <= h0 + 1


def test_tap_text_puts_caret_where_tapped(t):
    # 메모 글을 누르면 그 자리에 커서가 들어간 채로 수정이 시작돼요
    pg = t.page()
    t.save(pg, '첫 줄 내용입니다\n[ ] 혈압약 챙기기')
    t.tab(pg, 'notes'); pg.click('[data-note]'); pg.wait_for_timeout(200)
    box = pg.locator('#sheet .nl[data-ln="1"] .tx').bounding_box()
    pg.mouse.click(box['x'] + box['width'] * 0.45, box['y'] + box['height'] / 2); pg.wait_for_timeout(200)
    focused, before = pg.evaluate("(t=>[document.activeElement===t, t.value.slice(0,t.selectionStart).split('\\n').pop()])(document.querySelector('#ed'))")
    assert focused and before.startswith('[ ] 혈압약'), before


def test_wheel_change_while_editing_updates_text(t):
    # 글을 고치는 중에 바퀴로 날짜를 바꾸면 수정칸의 글도 같이 바뀌고, 저장해도 되돌아가지 않아요
    pg = t.page()
    t.save(pg, '12/20 3시 치과')
    t.tab(pg, 'notes'); pg.click('[data-note]'); pg.wait_for_timeout(200)
    pg.click('#edg'); pg.wait_for_timeout(200)
    pg.click('[data-act=whOpen]'); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{const c=document.querySelector('.wc[data-wk=d]'); c.scrollTop+=40*2; c.dispatchEvent(new Event('scroll'))})()")
    pg.wait_for_timeout(300); pg.click('[data-act=whDone]'); pg.wait_for_timeout(300)
    v = pg.input_value('#ed')
    assert '12/22' in v or '22' in v, v
    pg.click('[data-act=saveEdit]'); pg.wait_for_timeout(300)
    ev = list(t.state(pg)['ev'].values())
    assert ev[0]['date'].endswith('-12-22'), ev


def test_composer_draft_survives_tab_switch(t):
    # 오늘 입력창에 쓰다가 달력·메모에 다녀와도 글이 남아 있어요
    pg = t.page()
    pg.fill('#cmp', '내일 3시 치과 예약')
    t.tab(pg, 'cal'); t.tab(pg, 'notes'); t.tab(pg, 'today')
    assert pg.input_value('#cmp') == '내일 3시 치과 예약'
    pg.click('[data-act=saveCmp]'); pg.wait_for_timeout(200)
    t.tab(pg, 'notes'); t.tab(pg, 'today')
    assert pg.input_value('#cmp') == ''


def _one_row(pg):
    tops = pg.evaluate("[...document.querySelectorAll('.crow .qk, .crow .share-tg, .crow [data-act=saveCmp]')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.top + r.height / 2), Math.round(r.right)]; })")
    w = pg.evaluate('document.documentElement.clientWidth')
    assert len({tp for tp, _ in tops}) == 1 and max(r for _, r in tops) <= w, (tops, w)
    return len(tops)


def test_quick_pills_and_save_on_one_row(t):
    # 할 일·공유·저장 버튼이 한 줄에
    for width in (390, 360):
        pg = t.page(width=width)
        assert _one_row(pg) == 3
        if width == 390: pg.screenshot(path='/tmp/crow_plain.png', clip={'x': 0, 'y': 0, 'width': 390, 'height': 330})
    pg = t.page()
    t.settings(pg); pg.click('[data-act=spCreate]'); pg.wait_for_timeout(200); t.close_sheet(pg); t.tab(pg, 'today')
    assert _one_row(pg) == 3
    pg.screenshot(path='/tmp/crow_share.png', clip={'x': 0, 'y': 0, 'width': 390, 'height': 330})


def test_composer_three_lines_and_light_hint(t):
    pg = t.page()
    assert pg.get_attribute('#cmp', 'rows') == '3'
    lh = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('#cmp')).lineHeight)")
    assert pg.evaluate("document.querySelector('#cmp').clientHeight") >= lh * 3 - 1
    pc = pg.evaluate("getComputedStyle(document.querySelector('#cmp'), '::placeholder').color")
    assert 'rgba' in pc or 'oklab' in pc or 'color(' in pc, pc  # 반투명 = 연하게
    pg.screenshot(path='/tmp/cmp4.png', clip={'x': 0, 'y': 0, 'width': 390, 'height': 360})


def test_important_event_flag(t):
    # 중요(깃발)는 일정에만: 일정 카드의 중요 스위치 → 오늘 화면 '중요', 제목 앞 깃발, 달력 빨간 점. 할 일에는 깃발이 없어요
    pg = t.page()
    t.save(pg, '[ ] 우유 사기')
    t.save(pg, '12/25 병원 3시')
    assert pg.locator('.todo .star').count() == 0
    assert pg.locator('h2.hd.imp').count() == 0  # 깃발 일정이 없으면 중요 칸도 없어요
    t.open_note(pg, '병원')
    pg.click('[data-act=impEv]'); pg.wait_for_timeout(150)
    assert list(t.state(pg)['ev'].values())[0]['imp'] is True
    t.close_sheet(pg); t.tab(pg, 'today')
    hds = t.texts(pg, 'h2.hd b')
    assert hds.index('일주일 일정') < hds.index('중요') < hds.index('할 일'), hds
    imp = pg.locator('h2.hd.imp + .list').inner_text()
    assert '병원' in imp and '12/25' in imp and '우유' not in imp, imp
    assert pg.locator('h2.hd.imp + .list .evr.imp .istar').count() == 1
    t.tab(pg, 'cal')
    assert pg.locator('.day[data-day="2026-12-25"] .dots i.imp').count() == 1


def test_home_has_only_pinned_important_todo(t):
    # 홈: 입력창 → 고정 → 일주일 일정 → 중요(그 뒤의 깃발 일정) → 할 일. 최근 메모는 없어요
    pg = t.page()
    t.save(pg, '집 주소 메모')
    t.save(pg, '[ ] 우유 사기')
    t.save(pg, '오늘 오후 3시 치과')
    t.save(pg, '내일 저녁 7시 모임')
    t.open_note(pg, '집 주소'); pg.click('[data-act=pin]'); pg.wait_for_timeout(100); t.close_sheet(pg)
    t.tab(pg, 'today')
    assert t.texts(pg, 'h2.hd b') == ['고정', '일주일 일정', '할 일'], t.texts(pg, 'h2.hd b')
    today = pg.locator('.list.tdev').inner_text()
    assert '치과' in today and '모임' in today, today  # 내일 일정도 일주일 안이라 보여요
    assert pg.inner_text('.tabs [data-tab=today] .tl') == '홈'
    pg.screenshot(path='/home/claude/prev/home.png', full_page=True)


def test_send_event_shares_text_with_one_short_link(t):
    pg = t.page()
    t.save(pg, '이종화 장로님 부부 모임 17일\n장소: Kyoto Japanese Restaurant 7시')
    pg.evaluate("""() => { window.__sh = null; navigator.canShare = () => true;
      navigator.share = async d => { window.__sh = { title: d.title, text: d.text, files: await Promise.all((d.files || []).map(async f => ({ name: f.name, type: f.type, body: await f.text() }))) }; }; }""")
    t.open_note(pg, '부부 모임')
    pg.click('[data-act=sendEv]'); pg.wait_for_timeout(300)
    sh = pg.evaluate('window.__sh')
    ls = sh['text'].split('\n')
    assert ls[:3] == ['이종화 장로님 부부 모임', '12월 17일 목요일 오후 7:00', '장소: Kyoto Japanese Restaurant'], sh['text']
    assert not sh['files']  # 파일 첨부 대신 링크
    import base64, json
    from urllib.parse import urlparse
    assert len(ls) == 6 and ls[4] == '📅 눌러서 내 달력에 넣기', sh['text']  # 링크는 짧게 하나만
    u = urlparse(ls[5]); assert u.path.startswith('/e/'), ls[5]
    code = u.path[3:]; a = base64.urlsafe_b64decode(code + '=' * (-len(code) % 4)).decode().split('\x1f')
    assert a == ['이종화 장로님 부부 모임', '20261217', '1900', '', '', '', '장소: Kyoto Japanese Restaurant'], a
    pg.screenshot(path='/home/claude/prev/send-event.png')
    pg.click('[data-act=impEv]'); pg.wait_for_timeout(150)
    assert pg.get_attribute('[data-act=impEv]', 'aria-pressed') == 'true'
    pg.locator('.edc').first.screenshot(path='/home/claude/prev/edc.png')


def test_edit_converts_only_new_relative_lines(t):
    pg = t.page()
    t.save(pg, '장보기 메모')
    t.open_note(pg, '장보기')
    pg.click('#edg')
    pg.fill('#ed', '장보기 메모\n모레 3시 마트')
    pg.click('[data-act=saveEdit]'); pg.wait_for_timeout(150)
    assert t.state(pg)['notes'][0]['text'] == '장보기 메모\n12/11(금) 3시 마트'


def test_edit_mode_has_no_todo_button_or_plain_todo_chip(t):
    # 메모 고칠 때: '할 일' 버튼 없음, 날짜 없는 할 일은 '할 일' 칩도 없음 (날짜 있으면 '할 일 · ~까지'는 보여요)
    pg = t.page()
    t.save(pg, '[ ] 테스트')
    t.open_note(pg, '테스트')
    pg.click('#edg'); pg.wait_for_timeout(200)
    assert pg.locator('#sheet .qrow').count() == 0
    assert pg.locator('#edChips .chip').count() == 0
    pg.fill('#ed', '[ ] 12/24 테스트'); pg.dispatch_event('#ed', 'input'); pg.wait_for_timeout(100)
    assert '까지' in pg.inner_text('#edChips')


def test_tap_outside_closes_note_sheet(t):
    pg = t.page()
    t.save(pg, '바깥 누르기')
    t.tab(pg, 'notes')
    t.open_note(pg, '바깥'); pg.wait_for_timeout(400)
    pg.mouse.click(200, 40); pg.wait_for_timeout(400)  # 창 위쪽 어두운 곳
    assert pg.is_hidden('#sheet')
    assert pg.locator('#view .note').count() == 1  # 뒤 화면 메모가 눌려 열리지 않음
    # 고치는 중에 바깥을 누르면 저장하고 닫혀요
    t.open_note(pg, '바깥'); pg.wait_for_timeout(400)
    pg.click('#edg'); pg.wait_for_timeout(150); pg.fill('#ed', '바깥 누르기 저장')
    pg.mouse.click(200, 40); pg.wait_for_timeout(400)
    assert pg.is_hidden('#sheet') and t.state(pg)['notes'][0]['text'] == '바깥 누르기 저장'


def test_delete_from_sheet_shakes_and_falls(t):
    # 메모 창에서 지우면 종이처럼 흔들리다 떨어져요
    pg=t.page()
    t.save(pg,'12/15 병원 3시')
    t.tab(pg,'notes'); t.open_note(pg,'병원'); pg.wait_for_timeout(400)
    pg.click('[data-act=trash]'); pg.click('[data-act=trash]'); pg.wait_for_timeout(250)
    an = pg.evaluate("getComputedStyle(document.querySelector('#sheet')).animationName")
    assert an == 'fall'
    pg.wait_for_timeout(1100)
    assert pg.is_hidden('#sheet') and pg.locator('#view .note').count() == 0


def test_share_on_save_opens_send_sheet(t):
    # 함께 쓰는 공간이 없으면: 공유를 켜고 저장하면 바로 보내기 창
    pg = t.page()
    pg.evaluate("() => { window.__s = []; navigator.share = async d => { window.__s.push(d.text) } }")
    for text in ('12월 20일 3시 주차 봉사', '우유 사기'):
        pg.click('[data-act=cmpShare]'); t.save(pg, text)
    sent = pg.evaluate('window.__s')
    assert len(sent) == 2 and '/e/' in sent[0] and sent[1] == '우유 사기', sent
    assert pg.get_attribute('[data-act=cmpShare]', 'aria-pressed') == 'false'
    t.save(pg, '그냥 메모')
    assert len(pg.evaluate('window.__s')) == 2


def test_home_week_shows_seven_days_once(t):
    # 가짜 오늘: 12/9(수) → 12/15까지
    pg = t.page()
    for x in ('12월 15일 3시 안과', '12월 16일 3시 미용실', '매일 아침 8시 약 먹기'):
        t.save(pg, x)
    t.tab(pg, 'today')
    week = pg.locator('.list.tdev').inner_text()
    assert '안과' in week and '미용실' not in week, week  # 7일째까지만
    assert week.count('약 먹기') == 1, week  # 매일 반복은 한 번만

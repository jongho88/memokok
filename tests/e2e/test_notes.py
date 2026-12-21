# 메모 화면: 목록, 상세, 편집, 종류 필터, 반복, 애매한 날짜


def test_list_and_detail_strip_marks(t):
    pg = t.page()
    for x in ['12/3 청소 매주 #집 @종호', '12/10 월세 내기 매달']:
        t.save(pg, x)
    t.tab(pg, 'notes')
    rows = {r.locator('.h .nt').inner_text(): r.locator('.chips').inner_text().replace('\n', ' ') for r in pg.locator('#view .note').all()}
    assert rows == {'12/3 청소': '매주 #집 @종호', '12/10 월세 내기': '매달'}, rows
    t.open_note(pg, '청소')
    assert pg.inner_text('.nbody') == '12/3 청소'
    pg.click('#edg')
    assert pg.input_value('#ed') == '12/3 청소 매주 #집 @종호'  # 편집할 땐 원문 그대로


def test_anniversary_with_repeat_word_at_end(t):
    # v1.8.9: "매년"이 맨 끝에 있어도 본문은 깔끔하게
    pg = t.page()
    t.save(pg, '4/3 생일 @유정 #생일 매년')
    t.open_note(pg, '생일')
    assert pg.inner_text('.nbody') == '4/3 생일'
    ev = list(t.state(pg)['ev'].values())[0]
    assert (ev['kind'], ev['repeat'], ev['date']) == ('anniv', 'yearly', '2027-04-03'), ev


def test_kind_filter_counts_and_english_label(t):
    pg = t.page()
    for x in ['12/20 점심', '[ ] 우유 사기', '4/3 생일 @유정', '그냥 메모']:
        t.save(pg, x)
    t.tab(pg, 'notes')
    assert pg.inner_text('.kfilter').replace('\n', ' ') == '전체 4 일정 1 할 일 1 기념일 1 메모 1'
    pg.click('[data-nf=todo]')
    pg.wait_for_timeout(100)
    notes = t.texts(pg, '#view .note')
    assert len(notes) == 1 and '우유 사기' in notes[0], notes
    t.blur(pg)
    pg.click('[data-lang=en]')
    pg.wait_for_timeout(150)
    assert 'Anniv. 1' in pg.inner_text('.kfilter').replace('\n', ' ')


def test_type_chips_stay_in_tag_view(t):
    pg = t.page()
    t.save(pg, '[ ] 우유 사기 #장보기 @유정')
    t.tab(pg, 'notes')
    pg.click('[data-nv=tag]')
    pg.wait_for_timeout(100)
    assert pg.is_visible('.kfilter') and pg.is_visible('.vsw') and pg.is_visible('[data-tag]')
    assert not pg.query_selector('.kfilter [aria-pressed=true]')
    pg.click('[data-nv=per]')
    pg.wait_for_timeout(100)
    assert pg.is_visible('.kfilter') and pg.is_visible('[data-per]')
    pg.click('[data-nf=todo]')
    pg.wait_for_timeout(100)
    assert pg.get_attribute('[data-nf=todo]', 'aria-pressed') == 'true'
    assert pg.get_attribute('[data-nv=per]', 'aria-pressed') == 'false'


def test_long_title_stays_on_screen(t):
    pg = t.page()
    t.save(pg, '1. 메모에서 태그를 선택하면 밑에 있는 메뉴들이 없어짐. 한번더 태그를 선택하면 나타남.\n[ ] 2. 오늘의 입력창에 입력하다가 달력이나 메모로 잠깐 다녀오면 내용이 없어짐.')
    t.tab(pg, 'notes')
    r = pg.eval_on_selector('#view .note .h .nt', 'e => e.getBoundingClientRect().right')
    w = pg.evaluate('document.documentElement.clientWidth')
    assert r <= w, (r, w)


def test_event_card_shows_other_lines(t):
    pg = t.page()
    t.save(pg, '이 종화 장로님 하고 저녁식사\n부부 모임 장소는 일식집 내일 저녁 7시')
    t.open_note(pg, '종화')
    assert pg.inner_text('.edc .ttl') == '이 종화 장로님 하고 저녁식사'
    assert pg.inner_text('.edc .det') == '부부 모임 장소는 일식집'
    t.close_sheet(pg); t.tab(pg, 'cal')
    assert pg.inner_text('.evr .ttl') == '이 종화 장로님 하고 저녁식사'
    assert pg.inner_text('.evr .det') == '부부 모임 장소는 일식집'


def test_date_line_and_time_line_make_one_event(t):
    pg = t.page()
    t.save(pg, '이종화 장로님 하고 저녁식사 부부 모임 17일\n장소: Kyoto Japanese Restaurant 7시 @이종화')
    evs = list(t.state(pg)['ev'].values())
    assert len(evs) == 1, evs
    assert evs[0]['date'].endswith('-17') and evs[0]['time'] == '19:00', evs[0]
    t.open_note(pg, '이종화')
    assert pg.locator('.edc').count() == 1
    assert pg.inner_text('.edc .ttl') == '이종화 장로님 하고 저녁식사 부부 모임'
    assert pg.inner_text('.edc .det') == '장소: Kyoto Japanese Restaurant'


def test_support_tab_is_right_of_notes(t):
    pg = t.page()
    tabs = pg.eval_on_selector_all('.tabs button', 'bs => bs.map(b => b.dataset.tab)')
    assert tabs == ['today', 'cal', 'notes', 'support'], tabs
    t.tab(pg, 'support')
    assert pg.locator('.sup-btn').count() == 1
    assert pg.get_attribute('.sup-btn', 'target') == '_blank'
    assert pg.get_attribute('.sup-btn', 'rel') == 'noopener noreferrer'
    assert pg.is_hidden('#fab')
    assert pg.inner_text('.sup-btn').split('\n') == ['Buy Me a Coffee로', '커피 한 잔 응원하기'], pg.inner_text('.sup-btn')
    assert pg.locator('.sup [data-act=kakao]').count() == 1 and pg.locator('.sup-qr svg path').count() == 1
    assert pg.inner_text('.tabs [data-tab=support] .tl') == '후원'
    assert pg.eval_on_selector('.tabs [data-tab=support] .tl', 'e => getComputedStyle(e).visibility') == 'visible'
    pg.screenshot(path='/home/claude/prev/support-tab.png', full_page=True)
    pg.evaluate('window.scrollTo(0, document.body.scrollHeight)'); pg.wait_for_timeout(150)
    pg.screenshot(path='/home/claude/prev/support-bottom.png')
    pg.query_selector('.sup-share').screenshot(path='/home/claude/prev/support-share.png')
    pg.query_selector('.sup-qr').screenshot(path='/home/claude/prev/qr.png')


def test_note_row_has_no_written_date(t):
    # 목록 오른쪽의 고친 날짜는 일정 날짜와 헷갈려서 보이지 않아요
    pg = t.page()
    t.save(pg, '1/3일 교회 큰비 주차')
    t.tab(pg, 'notes')
    assert pg.locator('.note .h small').count() == 0


def test_custom_repeat(t):
    pg = t.page()
    t.save(pg, '에어필터 바꾸기 12월 20일')
    t.open_note(pg, '에어필터')
    pg.click('[data-act=repCustom]')
    pg.wait_for_timeout(100)
    pg.fill('#repN', '4')
    pg.select_option('#repU', 'm')
    pg.click('[data-act=repApply]')
    pg.wait_for_timeout(150)
    assert pg.locator('#repN').count() == 0
    reps = pg.inner_text('.reps')
    assert '4개월마다' in reps, reps
    assert list(t.state(pg)['ev'].values())[0]['repeat'] == 'every:4:m'


def test_unclear_date_goes_straight_to_calendar(t):
    # '확인 필요' 기능은 없앴어요: 날짜가 애매해도(요일이 안 맞아도) 바로 일정이 돼요
    pg = t.page()
    pg.fill('#cmp', '3개월마다 약 정리')
    pg.wait_for_timeout(100)
    assert '확인 필요' not in pg.inner_text('#cmpChips')
    pg.click('[data-act=saveCmp]')
    pg.wait_for_timeout(150)
    ev = list(t.state(pg)['ev'].values())
    assert len(ev) == 1 and ev[0]['repeat'] == 'every:3:m', ev


def test_old_broken_titles_are_repaired(t):
    # 옛 버전이 제목에 사람 이름을 남겨 저장했던 데이터도 다시 열면 고쳐져요
    pg = t.page()
    t.save(pg, '종호 친구 방문 이번주 목 금 토 @종호 #방문')
    t.set_state(pg, "for (const e of Object.values(S.ev)) { e.title = '종호 친구 방문 종호'; e.tags = []; e.people = []; }")
    assert [e['title'] for e in t.state(pg)['ev'].values()] == ['종호 친구 방문']
    row = t.texts(pg, '.evr')[0]
    assert '12/10 ~ 12/12' in row and '#방문' in row and '@종호' in row, row


def _move(t, pg, note_text, to):
    # 날짜 바퀴를 열어 그 날로 돌리고 완료
    t.open_note(pg, note_text)
    pg.locator('[data-act=whOpen][data-which=start]').first.click()
    pg.wait_for_timeout(150)
    pg.evaluate(f"""() => {{ const c = document.querySelector('.wc[data-wk=d]'); c.scrollTop = [...c.children].findIndex(x => x.dataset.wv === '{to}') * 40; }}""")
    pg.wait_for_timeout(150)
    pg.click('[data-act=whDone]')
    pg.wait_for_timeout(200)


def test_moving_date_rewrites_note_text(t):
    pg = t.page()
    t.save(pg, '12/20 3시 점심 약속 #교회 @민수')
    _move(t, pg, '점심 약속', '2026-12-25')
    assert '메모 글도 고쳤어요' in pg.inner_text('#toast')
    s = t.state(pg)
    assert s['notes'][0]['text'] == '12/25 3시 점심 약속 #교회 @민수'
    ev = list(s['ev'].values())
    assert [(e['date'], e['time'], e['title']) for e in ev] == [('2026-12-25', '15:00', '점심 약속')], ev
    assert pg.inner_text('#sheet .nbody').startswith('12/25')
    # 다시 열어도 일정이 하나만 그대로 (새로 만들어지거나 지워지지 않음)
    t.close_sheet(pg)
    t.set_state(pg, '')
    assert [e['date'] for e in t.state(pg)['ev'].values()] == ['2026-12-25']
    t.tab(pg, 'cal')
    pg.click('.day[data-day="2026-12-25"]')
    assert any('점심 약속' in r for r in t.texts(pg, '.evr'))


def test_moving_date_keeps_other_lines_and_weekday(t):
    pg = t.page()
    t.save(pg, '장보기 목록\n12월 20일(일) 가족 모임\n12/22 치과')
    _move(t, pg, '가족 모임', '2026-12-26')
    assert t.state(pg)['notes'][0]['text'] == '장보기 목록\n12월 26일(토) 가족 모임\n12/22 치과'
    assert sorted(e['date'] for e in t.state(pg)['ev'].values()) == ['2026-12-22', '2026-12-26']


def test_moving_relative_date_keeps_text(t):
    pg = t.page()
    t.save(pg, '내일 점심')
    _move(t, pg, '점심', '2026-12-25')
    assert '메모 글은 그대로' in pg.inner_text('#toast')
    s = t.state(pg)
    assert s['notes'][0]['text'] == '내일 점심'
    assert [e['date'] for e in s['ev'].values()] == ['2026-12-25']


def test_english_today_inside_korean_memo_is_not_a_date(t):
    # "Pho Today에서"의 Today는 가게 이름이라 따로 일정을 만들지 않아요
    pg = t.page()
    t.save(pg, '12월 13일 사링방 모임 12:30\nPho Today에서')
    ev = list(t.state(pg)['ev'].values())
    assert [(e['date'], e['time'], e['title']) for e in ev] == [('2026-12-13', '12:30', '사링방 모임')], ev


def test_wrong_saved_event_is_cleaned_up_but_edited_one_kept(t):
    # 예전 버전이 만든 잘못된 "Pho" 일정은 다시 열면 지워지고, 직접 고친 일정은 남아요
    pg = t.page()
    t.save(pg, '12월 13일 사링방 모임 12:30\nPho Today에서')
    t.save(pg, '점심 Today 같이\n두 번째 줄')
    js = """const add = (n, line, manual) => { const key = MK.hash(line); S.ev[n.id + ':' + key] = { id: n.id + ':' + key, noteId: n.id, key, date: '2026-12-09', end: null, time: null, endTime: null, title: 'x', tags: [], people: [], repeat: null, kind: 'event', logs: {}, skips: [], manual }; };
      add(S.notes[1], 'Pho Today에서', false); add(S.notes[0], '점심 Today 같이', true);"""
    t.set_state(pg, js)
    ev = sorted((e['title'], e['date']) for e in t.state(pg)['ev'].values())
    assert ev == [('x', '2026-12-09'), ('사링방 모임', '2026-12-13')], ev  # Pho는 지워지고, 직접 고친 x는 남음

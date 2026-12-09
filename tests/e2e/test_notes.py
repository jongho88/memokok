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
    pg.click('[data-act=edit]')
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


def test_unclear_date_suggestion_accept(t):
    pg = t.page()
    pg.fill('#cmp', '3개월마다 약 정리')
    pg.wait_for_timeout(100)
    assert '확인 필요' in pg.inner_text('#cmpChips')
    pg.click('[data-act=saveCmp]')
    pg.wait_for_timeout(150)
    assert t.state(pg)['ev'] == {}  # 애매하면 바로 넣지 않음
    t.open_note(pg, '약 정리')
    assert '애매한 날짜' in pg.inner_text('#sheet .box')
    pg.click('[data-acc]')
    pg.wait_for_timeout(150)
    ev = list(t.state(pg)['ev'].values())
    assert len(ev) == 1 and ev[0]['repeat'] == 'every:3:m' and ev[0]['date'] == '2026-12-09', ev


def test_old_broken_titles_are_repaired(t):
    # 옛 버전이 제목에 사람 이름을 남겨 저장했던 데이터도 다시 열면 고쳐져요
    pg = t.page()
    t.save(pg, '종호 친구 방문 이번주 목 금 토 @종호 #방문')
    t.set_state(pg, "for (const e of Object.values(S.ev)) { e.title = '종호 친구 방문 종호'; e.tags = []; e.people = []; }")
    assert [e['title'] for e in t.state(pg)['ev'].values()] == ['종호 친구 방문']
    row = t.texts(pg, '.evr')[0]
    assert '12/10 ~ 12/12' in row and '#방문' in row and '@종호' in row, row

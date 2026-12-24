# 메모 페이지: 검색창 + 쓴 날짜 순서(묶음 없음), 고정은 제자리에 핀 표시, 검색 형광펜, 날짜로 찾기
D = "const D=(y,m,d)=>new Date(y,m-1,d,10).getTime();"


def seed(t, pg):
    """여러 달에 걸친 메모 (오늘 2026-12-09 수요일 기준)"""
    items = [('장보기 우유', (2026, 12, 9)), ('아이디어 메모', (2026, 12, 7)), ('교회 회의 메모', (2026, 12, 2)),
             ('[ ] 은행 서류', (2026, 11, 20)), ('가게 점검 메모', (2026, 11, 3)), ('작년 메모', (2025, 12, 30)),
             ('[x] 세탁기 수리 전화', (2026, 12, 8)), ('12/3 지난 약속', (2026, 11, 28))]
    for x, _ in reversed(items):
        t.save(pg, x)
    when = ','.join(f'D({y},{m},{d})' for _, (y, m, d) in items)
    t.set_state(pg, D + f"const W=[{when}]; S.notes.forEach((n,i)=>{{n.u=n.c=W[i]}}); for (const e of Object.values(S.ev)) if (e.title==='지난 약속') e.date='2026-12-03'")
    t.tab(pg, 'notes')


def heads(pg):
    return pg.evaluate("[...document.querySelectorAll('.ngrp')].map(h => h.querySelector('b').textContent + '·' + h.querySelector('span').textContent + (h.getAttribute('aria-expanded') === 'false' ? '·접힘' : ''))")


def test_written_date_order_with_mark(t):
    # 쓴 날짜 순서 그대로 (끝난 메모·할 일 메모도 제자리), 오른쪽에 쓴 날짜 '12/7', 다른 해는 '25/12/30'
    pg = t.page()
    seed(t, pg)
    assert pg.locator('.ngrp').count() == 0
    assert t.texts(pg, '#view .note .nt') == ['장보기 우유', '세탁기 수리 전화', '아이디어 메모', '교회 회의 메모', '12/3 지난 약속', '은행 서류', '가게 점검 메모', '작년 메모']
    assert t.texts(pg, '#view .note .nwr') == ['10:00', '12/8', '12/7', '12/2', '11/28', '11/20', '11/3', '25/12/30']
    # 고쳐도 자리는 그대로 (쓴 날짜 기준)
    t.set_state(pg, "S.notes.find(n => n.text === '작년 메모').u = Date.now()")
    t.tab(pg, 'notes')
    assert t.texts(pg, '#view .note .nt')[-1] == '작년 메모'


def test_pin_stays_in_place_with_gray_pin(t):
    pg = t.page()
    seed(t, pg)
    t.open_note(pg, '가게 점검')
    pg.click('[data-act=pin]')
    pg.wait_for_timeout(150)
    assert pg.get_attribute('[data-act=pin]', 'aria-pressed') == 'true'
    t.close_sheet(pg)
    names = t.texts(pg, '#view .note .nt')
    assert names.index('가게 점검 메모') == 6  # 위로 올라가지 않고 제자리
    row = pg.locator('#view .note', has_text='가게 점검')
    assert row.locator('.mk .m2 .pinw').count() == 1 and pg.locator('#view .note .pinw').count() == 1  # 왼쪽 표시 칸의 핀 자리, 빨간 핀
    xs = pg.eval_on_selector_all('#view .note .nt', 'es => [...new Set(es.map(e => Math.round(e.getBoundingClientRect().left)))]')
    assert len(xs) == 1, xs  # 표시가 있든 없든 제목은 같은 자리에서 시작
    n = [n for n in t.state(pg)['notes'] if n['text'] == '가게 점검 메모'][0]
    assert n['pins'] == ['test-u1'] and n['u'] < 1796000000000  # 내 아이디로만, 고친 시간은 안 바뀜
    t.tab(pg, 'today')
    assert '가게 점검 메모' in pg.inner_text('.list.pinbox') and pg.locator('.list.pinbox .pinw').count() == 0  # 홈 고정 칸엔 핀 표시 없음
    pg.screenshot(path='/home/claude/prev/notes-written.png')
    t.tab(pg, 'notes'); pg.screenshot(path='/home/claude/prev/notes-written.png')
    t.open_note(pg, '가게 점검')
    pg.click('[data-act=pin]')
    pg.wait_for_timeout(150)
    t.close_sheet(pg)
    assert pg.locator('#view .note .pinw').count() == 0


def test_search_is_flat_and_highlights(t):
    pg = t.page()
    seed(t, pg)
    pg.fill('#q', '메모')
    pg.wait_for_timeout(150)
    assert pg.locator('.ngrp').count() == 0
    assert pg.locator('#view .note').count() == 4  # 아이디어·교회 회의·가게 점검·작년 메모 (지난 달 것도 다 나옴)
    assert pg.locator('#view .note mark.hit').first.inner_text() == '메모'
    assert pg.evaluate('document.activeElement.id') == 'q'


def test_search_by_date_words(t):
    pg = t.page()
    seed(t, pg)
    for q, want in [('11월', {'은행 서류', '가게 점검 메모', '12/3 지난 약속'}), ('지난주', {'교회 회의 메모', '12/3 지난 약속'}),
                    ('12/3', {'12/3 지난 약속'}), ('2025년 12월', {'작년 메모'}), ('오늘', {'장보기 우유'})]:
        pg.fill('#q', q)
        pg.wait_for_timeout(150)
        got = {x.split(' | ')[0] for x in t.texts(pg, '#view .note .nt')}
        assert got == want, (q, got)
    assert '에 쓰거나 일정이 있는 메모' in pg.inner_text('#view .muted')


def test_many_notes_load_50_at_a_time_with_month_marks(t):
    pg = t.page()
    t.save(pg, '첫 메모')
    t.set_state(pg, D + "S.notes=[]; const base=D(2026,12,9); for (let i=0;i<120;i++){ const c=base-i*86400000*4; S.notes.push({id:'m'+i,text:'메모 '+i,c,u:c,del:null,ign:[],acc:[]}); }")
    t.tab(pg, 'notes')
    assert pg.locator('#view .note').count() == 50 and pg.locator('#moreNotes').count() == 1
    assert t.texts(pg, '.mdiv')[:2] == ['11월', '10월'], t.texts(pg, '.mdiv')
    pg.evaluate("document.querySelector('#moreNotes').scrollIntoView()"); pg.wait_for_timeout(500)
    assert pg.locator('#view .note').count() == 100, pg.locator('#view .note').count()
    pg.evaluate("document.querySelector('#moreNotes').scrollIntoView()"); pg.wait_for_timeout(500)
    assert pg.locator('#view .note').count() == 120 and pg.locator('#moreNotes').count() == 0
    assert '2026년' not in ' '.join(t.texts(pg, '.mdiv')) and any('2026' not in x and '2025' in x for x in t.texts(pg, '.mdiv'))
    pg.evaluate("window.scrollTo(0,0)"); pg.screenshot(path='/home/claude/prev/many.png')

# 메모 페이지 정리: 상태별 묶음(다가오는 일정·할 일·메모), 끝난 메모 뒤로, 고정, 검색 형광펜, 날짜로 찾기
D = "const D=(y,m,d)=>new Date(y,m-1,d,10).getTime();"


def seed(t, pg):
    """여러 달에 걸친 메모 (오늘 2026-12-09 수요일 기준)"""
    items = [('장보기 우유', (2026, 12, 9)), ('아이디어 메모', (2026, 12, 7)), ('교회 회의 메모 #교회', (2026, 12, 2)),
             ('[ ] 은행 서류', (2026, 11, 20)), ('가게 점검 메모', (2026, 11, 3)), ('작년 메모', (2025, 12, 30)),
             ('[x] 세탁기 수리 전화', (2026, 12, 8)), ('12/3 지난 약속', (2026, 11, 28))]
    for x, _ in reversed(items):
        t.save(pg, x)
    when = ','.join(f'D({y},{m},{d})' for _, (y, m, d) in items)
    t.set_state(pg, D + f"const W=[{when}]; S.notes.forEach((n,i)=>{{n.u=n.c=W[i]}}); for (const e of Object.values(S.ev)) if (e.title==='지난 약속') e.date='2026-12-03'")
    t.tab(pg, 'notes')


def heads(pg):
    return pg.evaluate("[...document.querySelectorAll('.ngrp')].map(h => h.querySelector('b').textContent + '·' + h.querySelector('span').textContent + (h.getAttribute('aria-expanded') === 'false' ? '·접힘' : ''))")


def test_groups_by_state_not_edit_date(t):
    pg = t.page()
    seed(t, pg)
    t.tab(pg, 'today')
    t.save(pg, '12/24 성탄 예배')
    t.save(pg, '12/15 병원')  # 오늘(12/9)보다 뒤 → 다가오는 일정, 가까운 날짜가 위
    t.tab(pg, 'notes')
    assert heads(pg) == ['할 일·1개', '다가오는 일정·2개', '메모·5개', '지난 메모·2개·접힘'], heads(pg)
    up = pg.evaluate("[...document.querySelectorAll('.ngrp')][1].nextElementSibling.innerText")
    assert up.index('병원') < up.index('성탄'), up
    assert '12/15(화)' in up and '12/24(목)' in up, up  # 오른쪽은 일정 날짜
    assert t.texts(pg, '.ngrp + .list .todo .tx') == ['은행 서류']  # 할 일은 오늘 화면처럼 체크 줄로
    assert pg.locator('.ngrp[aria-expanded]').count() == 1  # 접히는 건 지난 메모뿐
    pg.screenshot(path='/home/claude/prev/notes-layout.png', full_page=True)


def test_upcoming_shows_one_month_rest_folded(t):
    pg = t.page()
    t.save(pg, '12/20 회의')
    t.save(pg, '1/16 생일 파티')  # 한 달 넘음 → 접힘, 내년이라 27년
    t.tab(pg, 'notes')
    v = pg.inner_text('#view')
    assert '회의' in v and '생일 파티' not in v, v
    pg.click('[data-k=uplater]'); pg.wait_for_timeout(100)
    assert '1/16(토) 27년' in pg.inner_text('#view'), pg.inner_text('#view')


def test_todo_group_checks_like_today(t):
    pg = t.page()
    t.save(pg, '[ ] 우유 사기')
    t.tab(pg, 'notes')
    pg.click('.todo .cb'); pg.wait_for_timeout(120)
    assert pg.locator('.todo.pend').count() == 1  # 확인 누를 때까지 남음
    pg.click('.todo .okb'); pg.wait_for_timeout(120)
    assert pg.locator('.todo').count() == 0


def test_finished_notes_go_to_bottom(t):
    pg = t.page()
    seed(t, pg)
    pg.click('.ngrp[data-k="done"]')
    pg.wait_for_timeout(100)
    done = t.texts(pg, '.list.past .note .nt')
    assert sorted(done) == sorted(['세탁기 수리 전화', '12/3 지난 약속']), done
    # 아직 안 끝난 할 일(은행 서류)이나 그냥 메모는 지난 메모가 아님
    assert all('은행' not in x and '장보기' not in x for x in done)


def test_pin_moves_note_to_top_and_is_personal(t):
    pg = t.page()
    seed(t, pg)
    t.open_note(pg, '가게 점검')
    pg.click('[data-act=pin]')
    pg.wait_for_timeout(150)
    assert pg.get_attribute('[data-act=pin]', 'aria-pressed') == 'true'
    t.close_sheet(pg)
    assert heads(pg)[0] == '고정·1개'
    assert pg.locator('#view .note').first.inner_text().startswith('가게 점검')
    n = [n for n in t.state(pg)['notes'] if n['text'] == '가게 점검 메모'][0]
    assert n['pins'] == ['test-u1'] and n['u'] < 1796000000000  # 내 아이디로만, 고친 시간은 안 바뀜
    t.open_note(pg, '가게 점검')
    pg.click('[data-act=pin]')
    pg.wait_for_timeout(150)
    t.close_sheet(pg)
    assert '고정·1개' not in heads(pg)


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

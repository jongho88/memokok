# 모음 페이지: 검색, 최근에 쓴 태그 순서 10개 + 더 보기, 즐겨찾기 태그


def make_tags(t, pg, n=13):
    names = ['교회', '가게', '집', '건강', '운동', '여행', '가족', '세금', '차', '은행', '학교', '친구', '쇼핑'][:n]
    for i, g in enumerate(names):
        t.save(pg, f'메모 {i} #{g}' + (' @민수' if i == 0 else ''))
        pg.wait_for_timeout(15)
    return names


def tag_names(pg):
    return pg.evaluate("[...document.querySelectorAll('.tagcloud button')].map(b => b.dataset.tag)")


def test_recent_tags_first_then_more(t):
    pg = t.page()
    names = make_tags(t, pg)
    t.tab(pg, 'col')
    assert tag_names(pg) == names[::-1][:10]  # 최근에 쓴 순서로 10개
    assert pg.inner_text('[data-act=tagsMore]') == '태그 더 보기 (3개 더)'
    pg.click('[data-act=tagsMore]')
    pg.wait_for_timeout(100)
    assert len(tag_names(pg)) == 13


def test_favorite_tag_comes_first(t):
    pg = t.page()
    make_tags(t, pg)
    t.tab(pg, 'col')
    pg.click('[data-act=tagsMore]')
    pg.click('[data-tag="교회"]')
    pg.wait_for_timeout(150)
    pg.click('[data-act=favTag]')
    pg.wait_for_timeout(100)
    assert pg.get_attribute('[data-act=favTag]', 'aria-pressed') == 'true'
    t.close_sheet(pg)
    assert tag_names(pg)[0] == '교회' and pg.locator('.tagcloud button.fav .star').count() == 1
    pg.reload()
    pg.wait_for_selector('.tabs [data-tab=today]')
    t.tab(pg, 'col')
    assert tag_names(pg)[0] == '교회'  # 이 기기에 저장됨


def test_search_tags_people_and_notes(t):
    pg = t.page()
    make_tags(t, pg, 4)
    for i in range(6):
        t.save(pg, f'교회 준비 {i}')
    t.tab(pg, 'col')
    pg.fill('#q', '#교')
    pg.wait_for_timeout(150)
    assert tag_names(pg) == ['교회']
    assert pg.evaluate('document.activeElement.id') == 'q'
    pg.click('[data-nv=per]')
    pg.fill('#q', '민')
    pg.wait_for_timeout(150)
    assert pg.locator('.tagcloud button').count() == 0 and t.texts(pg, '.person .pn')[0].startswith('@민수')
    pg.fill('#q', '교회 준비')
    pg.wait_for_timeout(150)
    assert pg.locator('#view .note').count() == 5 and pg.locator('#view .note mark.hit').count() == 5
    pg.click('[data-act=colToNotes]')
    pg.wait_for_timeout(150)
    assert pg.get_attribute('.tabs [data-tab=notes]', 'aria-current') == 'page'
    assert pg.input_value('#q') == '교회 준비' and pg.locator('#view .note').count() == 6


def test_search_hides_empty_sections(t):
    # 검색 결과가 없는 칸은 '맞는 ~이 없어요' 대신 칸째 숨김
    pg = t.page()
    make_tags(t, pg, 3)
    t.tab(pg, 'col')
    pg.fill('#q', '교회')
    pg.wait_for_timeout(150)
    txt = pg.inner_text('#qres')
    assert '#교회' in txt and '맞는' not in txt
    heads = pg.evaluate("[...document.querySelectorAll('#qres h2 b')].map(b => b.textContent)")
    assert '사람' not in heads and '태그' in heads
    pg.fill('#q', '없는말')
    pg.wait_for_timeout(150)
    assert pg.evaluate("document.querySelectorAll('#qres h2').length") == 0
    assert '찾는 결과가 없어요' in pg.inner_text('#qres')


def test_view_pills_switch_and_toggle_back(t):
    # 메모 탭: 분류·사람 알약으로 보기 전환, 한 번 더 누르면 메모 목록으로
    pg = t.page()
    make_tags(t, pg, 3)
    t.tab(pg, 'notes')
    assert pg.locator('.tabs [data-tab]').count() == 4 and pg.locator('.tabs [data-tab=col]').count() == 0
    assert pg.locator('.kfilter').count() == 0
    pg.click('[data-nv=tag]'); pg.wait_for_timeout(120)
    assert pg.locator('.tagcloud button').count() >= 1 and pg.locator('.kfilter').count() == 0
    assert pg.get_attribute('.tabs [data-tab=notes]', 'aria-current') == 'page'
    pg.click('[data-nv=per]'); pg.wait_for_timeout(120)
    assert pg.locator('.tagcloud').count() == 0 and pg.get_attribute('[data-nv=per]', 'aria-pressed') == 'true'
    pg.click('[data-nv=per]'); pg.wait_for_timeout(120)
    assert pg.locator('.kfilter').count() == 0 and pg.locator('[data-nv][aria-pressed=true]').count() == 0


def test_one_search_box_kept_across_views(t):
    # 메모 탭 검색창은 하나: 분류·사람 보기로 바꿔도 같은 칸, 같은 검색어
    pg = t.page()
    t.save(pg, '교회 준비 #교회 @민수')
    t.tab(pg, 'notes')
    assert pg.locator('input.search').count() == 1
    pg.fill('#q', '교회'); pg.wait_for_timeout(120)
    pg.click('[data-nv=tag]'); pg.wait_for_timeout(120)
    assert pg.locator('input.search').count() == 1 and pg.input_value('#q') == '교회'
    assert pg.locator('.tagcloud button').count() == 1
    pg.click('[data-nv=tag]'); pg.wait_for_timeout(120)
    assert pg.input_value('#q') == '교회' and pg.locator('#view .note').count() == 1


def test_tag_page_has_no_upcoming_section(t):
    pg = t.page()
    t.save(pg, '12/20 병원 #병원')
    t.tab(pg, 'notes')
    pg.click('[data-nv=tag]'); pg.wait_for_timeout(120)
    pg.click('[data-tag="병원"]'); pg.wait_for_timeout(200)
    txt = pg.inner_text('#sheetIn')
    assert '다가오는 일정' not in txt and '#병원' in txt

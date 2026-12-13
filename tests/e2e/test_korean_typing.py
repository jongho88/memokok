# 한글 조합 입력(ㄱ→교→교회)이 끊기지 않는지: 검색창·입력창·편집칸
# 브라우저의 입력기(IME) 조합을 그대로 흉내 내요.


def ime_type(pg, chars):
    cdp = pg.context.new_cdp_session(pg)
    for steps in chars:
        for comp in steps[:-1]:
            cdp.send('Input.imeSetComposition', {'text': comp, 'selectionStart': len(comp), 'selectionEnd': len(comp)})
            pg.wait_for_timeout(25)
        cdp.send('Input.insertText', {'text': steps[-1]})
        pg.wait_for_timeout(25)


KYOHOE = [['ㄱ', '교', '교'], ['ㅎ', '회', '회']]


def test_korean_typing_in_search_boxes(t):
    pg = t.page()
    t.save(pg, '교회 회의 #교회')
    t.save(pg, '가게 점검')
    for tab, sel, res in [('notes', '#q', '#view .note'), ('col', '#q', '.tagcloud button')]:
        t.tab(pg, tab)
        pg.fill(sel, '')  # 검색창이 하나라 앞에서 쓴 검색어가 남아 있음
        pg.click(sel)
        ime_type(pg, KYOHOE)
        pg.wait_for_timeout(150)
        assert pg.input_value(sel) == '교회', (tab, pg.input_value(sel))
        assert pg.evaluate('document.activeElement.id') == sel[1:]
        assert pg.locator(res).count() == 1, tab  # 결과도 바로 바뀜


def test_korean_typing_in_composer_and_editor(t):
    pg = t.page()
    pg.click('#cmp')
    ime_type(pg, KYOHOE)
    assert pg.input_value('#cmp') == '교회'
    pg.click('[data-act=saveCmp]')
    pg.wait_for_timeout(120)
    t.open_note(pg, '교회')
    pg.click('#edg')
    pg.focus('#ed')
    pg.keyboard.press('End')
    ime_type(pg, [[' '], ['ㄱ', '교', '교'], ['ㅎ', '회', '회']])
    assert pg.input_value('#ed') == '교회 교회'

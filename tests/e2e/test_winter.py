def test_winter_scene_only_while_composer_is_idle(t):
    pg = t.page(width=390, height=760)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.wait_for_timeout(500)
    seen = "() => getComputedStyle(document.querySelector('.icecv')).opacity"
    assert pg.evaluate(seen) == '1'
    pg.click('#cmp'); pg.wait_for_timeout(700)
    assert pg.evaluate(seen) == '0'
    pg.fill('#cmp', '우유 사기')
    pg.evaluate("() => document.activeElement.blur()"); pg.wait_for_timeout(700)
    assert pg.evaluate(seen) == '0'   # 쓰던 글은 가리지 않아요
    pg.fill('#cmp', '')
    pg.evaluate("() => document.activeElement.blur()"); pg.wait_for_timeout(700)
    assert pg.evaluate(seen) == '1'
    assert not errs

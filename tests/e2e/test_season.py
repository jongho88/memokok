def test_season_scene_only_while_composer_is_idle(t):
    pg = t.page(width=390, height=760)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.wait_for_timeout(500)
    seen = "() => getComputedStyle(document.querySelector('.sncv')).opacity"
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


def test_season_scene_follows_month(t):
    pg = t.page(width=390, height=760)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    for month, name in ((0, 'winter'), (3, 'spring'), (6, 'summer'), (9, 'autumn')):
        pg.evaluate("m => { Date.prototype.getMonth = () => m }", month)
        t.tab(pg, 'notes'); t.tab(pg, 'today')
        pg.wait_for_timeout(1200)
        assert name in pg.get_attribute('.composer', 'class').split(), name
        pg.screenshot(path=f'/tmp/season-{name}.png', clip={'x': 0, 'y': 0, 'width': 390, 'height': 340})
    assert not errs, errs

#!/usr/bin/env python3
"""MemoKok 화면 테스트 (실제 브라우저로 버튼을 눌러 보는 테스트)

실행:  python3 tests/e2e/run.py            모두
       python3 tests/e2e/run.py calendar   이름에 calendar가 들어간 파일만

필요한 것: pip install playwright  &&  python3 -m playwright install chromium

하는 일:
  1) 저장소 파일을 임시 폴더에 복사하고 cloud.js만 tests/e2e/fake-cloud.js로 바꿔요.
     (진짜 Firebase 없이 '종호'로 로그인된 상태, 일정 공유도 메모리에서 흉내)
  2) 그 폴더를 로컬 서버로 열고, 시계를 2026-12-09 09:00 (뉴욕)으로 맞춘 브라우저로 tests/e2e/test_*.py를 돌려요.
  3) 각 테스트는 assert로 확인하고, 페이지에서 자바스크립트 오류가 나도 실패로 쳐요.
"""
import importlib.util, json, shutil, sys, tempfile, threading, time, traceback
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
NOW = datetime(2026, 12, 9, 9, 0, tzinfo=ZoneInfo('America/New_York'))  # 수요일
TZ = 'America/New_York'


def build_site():
    d = Path(tempfile.mkdtemp(prefix='memokok-e2e-'))
    for p in ROOT.iterdir():
        if p.name in ('.git', 'tests', 'node_modules'):
            continue
        (shutil.copytree if p.is_dir() else shutil.copy2)(p, d / p.name)
    shutil.copy2(HERE / 'fake-cloud.js', d / 'cloud.js')
    return d


def serve(directory):
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(directory)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_address[1]}'


class T:
    """테스트 하나에 넘겨주는 도우미"""

    def __init__(self, browser, base):
        self.browser, self.base, self.errors, self._ctx = browser, base, [], []

    def page(self, path='/', lang='ko', scheme='light', width=390, height=800, now=None):
        ctx = self.browser.new_context(viewport={'width': width, 'height': height}, locale='ko-KR' if lang == 'ko' else 'en-US',
                                       timezone_id=TZ, color_scheme=scheme, accept_downloads=True)
        self._ctx.append(ctx)
        pg = ctx.new_page()
        pg.clock.install(time=now or NOW)
        pg.clock.resume()
        pg.on('pageerror', lambda e: self.errors.append(str(e)))
        pg.goto(self.base + path)
        pg.wait_for_selector('.tabs [data-tab=today][aria-current=page]')
        pg.wait_for_timeout(150)
        return pg

    # ── 자주 쓰는 동작 ──
    def blur(self, pg):
        pg.evaluate('document.activeElement && document.activeElement.blur()')
        pg.wait_for_timeout(200)  # 빠른 입력 바가 사라질 때까지

    def save(self, pg, text):
        pg.fill('#cmp', text)
        pg.click('[data-act=saveCmp]')
        pg.wait_for_timeout(120)

    def tab(self, pg, name):
        self.blur(pg)
        if name in ('col', 'per'):  # 분류·사람은 메모 탭 안의 알약
            pg.click('.tabs [data-tab=notes]')
            pg.click(f'[data-nv={"tag" if name == "col" else "per"}][aria-pressed=false]')
        else:
            pg.click(f'.tabs [data-tab={name}]')
        pg.wait_for_timeout(150)

    def open_note(self, pg, has_text):
        self.tab(pg, 'notes')
        loc = pg.locator('#view .note', has_text=has_text)
        if not loc.count():  # 접힌 일정이나 할 일 줄에만 있으면 검색으로 찾아 열기
            pg.fill('#q', has_text); pg.wait_for_timeout(150)
            loc.first.click(); pg.wait_for_timeout(200)
            pg.evaluate("() => { const q = document.querySelector('#q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); }")
            pg.wait_for_timeout(100)
            return
        loc.first.click()
        pg.wait_for_timeout(200)

    def close_sheet(self, pg):
        pg.click('#sheet [data-act=close]')
        pg.wait_for_timeout(150)

    def settings(self, pg):
        self.blur(pg)
        pg.click('[data-act=settings]')
        pg.wait_for_timeout(200)

    def state(self, pg):
        return pg.evaluate("() => { const k = Object.keys(localStorage).find(k => k.startsWith('memokok.v1.')); return JSON.parse(localStorage.getItem(k)); }")

    def set_state(self, pg, js_body):
        """저장된 데이터를 직접 고친 뒤 다시 열기 (옛 버전 데이터 흉내). js_body 안에서 S를 고치면 돼요."""
        pg.evaluate("() => { const k = Object.keys(localStorage).find(k => k.startsWith('memokok.v1.')); const S = JSON.parse(localStorage.getItem(k)); "
                    + js_body + "; localStorage.setItem(k, JSON.stringify(S)); }")
        pg.reload()
        pg.wait_for_selector('.tabs [data-tab=today][aria-current=page]')
        pg.wait_for_timeout(150)

    def texts(self, pg, sel):
        return [e.inner_text().replace('\n', ' | ') for e in pg.locator(sel).all()]

    def done(self):
        for c in self._ctx:
            c.close()


def main(filters):
    files = sorted(HERE.glob('test_*.py'))
    if filters:
        files = [f for f in files if any(x in f.stem for x in filters)]
    site = build_site()
    srv, base = serve(site)
    passed, failed = 0, []
    t0 = time.time()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for f in files:
                spec = importlib.util.spec_from_file_location(f.stem, f)
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                for name in [n for n in dir(mod) if n.startswith('test_')]:
                    t = T(browser, base)
                    label = f'{f.stem}.{name}'
                    try:
                        getattr(mod, name)(t)
                        assert not t.errors, f'페이지 오류: {t.errors}'
                        passed += 1
                        print(f'  ✓ {label}')
                    except Exception as e:
                        failed.append(label)
                        print(f'  ✗ {label}\n      {type(e).__name__}: {e}')
                        if not isinstance(e, AssertionError):
                            traceback.print_exc()
                    finally:
                        t.done()
            browser.close()
    finally:
        srv.shutdown()
        shutil.rmtree(site, ignore_errors=True)
    print(f'\n화면 테스트: {passed}개 통과, {len(failed)}개 실패 ({time.time() - t0:.0f}초)')
    if failed:
        print('실패: ' + ', '.join(failed))
        sys.exit(1)


if __name__ == '__main__':
    main(sys.argv[1:])

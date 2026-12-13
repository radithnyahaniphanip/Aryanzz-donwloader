"""Trusted inline fixture only. This is not an untrusted-code sandbox."""
import argparse, json
from playwright.sync_api import sync_playwright

FIXTURE='''<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio proyek uji</title><style>*{box-sizing:border-box}body{margin:0;font:18px system-ui;background:#152033;color:#f5f7fb}main{max-width:760px;margin:auto;padding:24px}button{min-height:44px;padding:12px;background:#c4e8ce;color:#11251a;border:0;border-radius:8px}</style></head><body><main><h1>Studio proyek</h1><button id="create" type="button">Buka hasil</button><section id="result" hidden><h2>Proyek siap</h2></section></main><script>document.querySelector('#create').addEventListener('click',()=>{document.querySelector('#result').hidden=false;});</script></body></html>'''

def smoke(chromium=None):
    errors=[];blocked=[];results=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=chromium,headless=True)
        try:
            for width,height in [(390,844),(1280,800)]:
                context=browser.new_context(viewport={'width':width,'height':height},service_workers='block',accept_downloads=False,offline=True)
                try:
                    def route(r):
                        blocked.append('external request');r.abort()
                    context.route('**/*',route)
                    page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)[:300]));page.set_default_timeout(5000)
                    page.set_content(FIXTURE,wait_until='load',timeout=10000)
                    assert not page.locator('#result').is_visible()
                    page.locator('#create').click();page.locator('#result').wait_for(state='visible')
                    results.append({'viewport':width,'title':page.title(),'interactionPassed':True,'horizontalOverflow':page.evaluate('document.documentElement.scrollWidth > innerWidth + 1')})
                finally: context.close()
        finally: browser.close()
    return {'viewports':results,'pageErrors':errors,'blockedExternal':blocked,'passed':not errors and not blocked and all(not v['horizontalOverflow'] for v in results)}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--chromium');a=p.parse_args()
    r=smoke(a.chromium);print(json.dumps(r));raise SystemExit(0 if r['passed'] else 1)

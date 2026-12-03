"""Mocked browser UI checks; requires Playwright and Chromium."""
from pathlib import Path
import os,re
from jinja2 import Environment,FileSystemLoader
from playwright.sync_api import sync_playwright
r=Path(__file__).resolve().parents[1];env=Environment(loader=FileSystemLoader(r/'templates'),autoescape=True)
games={'bubble':'bubble_shooter','blaster':'math_blaster','sprint':'math_sprint','boss':'boss_battle'}
css=re.sub(r'^@import.*$','',(r/'static/css/global.css').read_text(),flags=re.M);js=(r/'static/js/adaptive_engine.js').read_text()
mock="""window.requests=[];window.failStart=false;window.failEnd=false;window.fetch=async(url,o={})=>{requests.push({url,body:o.body?JSON.parse(o.body):null});const ok=!(url.includes('session/start')&&failStart)&&!(url.includes('session/end')&&failEnd);return {ok,status:ok?200:503,json:async()=>url.includes('session/start')?{success:ok,session_id:ok?1:null}:url.includes('student/overview')?{student:{total_sessions:3}}:{grade:'Grade 3',ops:['+','-'],max_num:50,time:80,difficulty:'medium',success:ok}};};"""
def render(name,**kw):
 h=env.get_template(name).render(**kw);h=re.sub(r'<link[^>]+>','',h);h=h.replace('<style>','<style>'+css,1);h=h.replace('<script src="/static/js/adaptive_engine.js"></script>','<script>'+mock+js+'</script>');return h.replace('</head>','<script>'+mock+'</script></head>') if name=='hub.html' else h
with sync_playwright() as p:
 opts={'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}
 b=p.chromium.launch(**opts,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height in [(1280,900),(390,844)]:
  for game,filename in games.items():
   for mode in ['adaptive','easy','medium','hard']:
    page=b.new_page(viewport={'width':width,'height':height});page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(render('games/'+filename+'.html',grade='Grade 3'),wait_until='load');page.locator('.sq-launch').wait_for();assert not page.evaluate('gameActive');assert page.evaluate("requests.filter(x=>x.url.includes('session/start')).length")==0
    page.locator(f'[data-mode="{mode}"]').click();assert page.locator(f'[data-mode="{mode}"]').get_attribute('aria-pressed')=='true'
    if mode=='adaptive' and width==390:
     page.evaluate('failStart=true');page.locator('.sq-play').click();page.get_by_text('Could not start.',exact=False).wait_for();assert not page.evaluate('gameActive');page.evaluate('failStart=false')
    page.locator('.sq-play').click();page.wait_for_function('gameActive');assert page.evaluate('currentMode')==mode;assert page.evaluate('ai.mode')==mode
    assert page.evaluate("requests.filter(x=>x.url.includes('session/start')).at(-1).body.difficulty")==mode
    assert page.locator('#adaptiveHUD').is_visible()==(mode=='adaptive')
    if mode=='adaptive':assert page.evaluate('ai.adaptiveLevel')==1
    if game=='sprint':
     page.locator('.choice-btn').first.wait_for();page.keyboard.press(str(page.evaluate('currentQ.options.indexOf(currentQ.answer)+1')));page.wait_for_function('correctQ===1')
    elif game=='blaster':
     page.locator('.ans-btn').first.wait_for();page.keyboard.press(str(page.evaluate('answerOptions.indexOf(currentEq.answer)+1')));page.wait_for_function('correctShots===1')
    elif game=='boss':
     page.evaluate('slots=[bossA,bossB];fireAttack()');page.wait_for_function('correctAttempts===1')
    else:page.evaluate('fire()');page.wait_for_function('totalShots===1')
    page.evaluate('failEnd='+str(mode=='hard').lower());page.evaluate("endGame('timeout')");page.locator('#resultOverlay.show').wait_for();assert ('could not be saved' if mode=='hard' else 'Progress saved') in page.locator('#sqSaveStatus').inner_text()
    if game=='bubble':page.locator('#retryBtn').wait_for(state='visible')
    assert not errors,(game,mode,width,errors)
    print(f'{width}px {game:7} {mode:8} PASS',flush=True);page.close()
  page=b.new_page(viewport={'width':width,'height':height});page.set_content(render('hub.html',grade='Grade 3',avatar='star',student_name='Demo'),wait_until='load');assert page.locator('.game-card').count()==4;assert page.locator('.games-section').bounding_box()['y']<page.locator('#statsBar').bounding_box()['y'];assert page.evaluate("requests.filter(x=>x.url.includes('leaderboard')).length")==0;assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');page.screenshot(path=f'/tmp/qol-hub-{width}.png');page.close();print(f'{width}px hub PASS',flush=True)
 b.close()

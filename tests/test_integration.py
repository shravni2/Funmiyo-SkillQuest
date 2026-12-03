"""Run against your patched checkout using a fresh temporary DB, never your live data.
Usage: python tests/test_integration.py --repo C:\\path\\to\\Funmiyo-SkillQuest
"""
import argparse, importlib, os, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path
from contextlib import closing
p=argparse.ArgumentParser();p.add_argument('--repo',type=Path,required=True);args=p.parse_args();ROOT=args.repo.resolve()
TEMP=tempfile.TemporaryDirectory();os.environ['SKILLQUEST_DB_PATH']=str(Path(TEMP.name)/'test.db');os.environ['SECRET_KEY']='test-only-not-production';os.environ.pop('SKILLQUEST_HTTPS',None)
sys.path.insert(0,str(ROOT));sys.argv=[sys.argv[0]]
mod=importlib.import_module('app');mod.app.config.update(TESTING=True);mod.init_db()

def login(client,user='skq001',password='fun123'):
    r=client.post('/api/auth/login',json={'username':user,'password':password});assert r.status_code==200 and r.get_json()['success'],r.get_data(as_text=True)
    return client

def start(c,game='sprint'):
    r=c.post('/api/session/start',json={'game_type':game,'difficulty':'adaptive','level':1});assert r.status_code==200,r.get_data(as_text=True);return r.get_json()['session_id']

class Integration(unittest.TestCase):
    def setUp(self):self.c=login(mod.app.test_client())
    def test_pages_and_grade(self):
        self.assertTrue(self.c.get('/home').headers['Location'].endswith('/student/hub'))
        for route in ['/student/dashboard','/student/hub','/game/bubble','/game/blaster','/game/sprint','/game/boss']:
            with self.subTest(route=route):
                r=self.c.get(route);self.assertEqual(r.status_code,200)
                if route.startswith('/game') and shutil.which('node'):
                    for script in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',r.get_data(as_text=True),re.S|re.I):
                        if not script.strip():continue
                        f=Path(TEMP.name)/'rendered.js';f.write_text(script,encoding='utf-8');proc=subprocess.run(['node','--check',str(f)],capture_output=True,text=True);self.assertEqual(proc.returncode,0,proc.stderr)
        d=self.c.get('/api/adaptive/settings').get_json();self.assertEqual(d['grade'],'KG');self.assertEqual(d['ops'],['+']);self.assertEqual(d['time'],120);self.assertEqual(d['max_num'],5)
        other=login(mod.app.test_client(),'skq006');self.assertIn('÷',other.get('/api/adaptive/settings').get_json()['ops'])
    def test_roles(self):
        for user,role,password in [('teacher1','teacher','teacher123'),('parent1','parent','parent123'),('admin','admin','admin123')]:
            with self.subTest(role=role):
                c=login(mod.app.test_client(),user,password);self.assertEqual(c.get('/'+role+'/dashboard').status_code,200);self.assertEqual(c.get('/api/'+role+'/overview').status_code,200);self.assertNotEqual(c.get('/api/adaptive/settings').status_code,200)
        self.assertNotEqual(mod.app.test_client().get('/api/leaderboard').status_code,200)
        d=self.c.get('/api/leaderboard').get_json();self.assertTrue(all(r['roll_no']=='SKQ001' or r['roll_no'].startswith('anon-') for r in d['leaderboard']))
    def test_session_ownership_and_analytics(self):
        sid=start(self.c);other=login(mod.app.test_client(),'skq002')
        payload={'session_id':sid,'action_type':'answer','reaction_time':2,'operator_used':'+','success':True}
        self.assertEqual(other.post('/api/log/action',json=payload).status_code,403)
        self.assertEqual(self.c.post('/api/log/action',json={**payload,'reaction_time':-1}).status_code,400)
        for _ in range(10):self.assertEqual(self.c.post('/api/log/action',json=payload).status_code,200)
        final={'session_id':sid,'score':100,'total_attempts':10,'correct_attempts':10,'difficulty':'adaptive','level':1}
        self.assertEqual(other.post('/api/session/end',json=final).status_code,409)
        r=self.c.post('/api/session/end',json=final);self.assertEqual(r.status_code,200);self.assertEqual(r.get_json()['stars'],3)
        self.assertEqual(self.c.post('/api/session/end',json=final).status_code,409)
        self.assertEqual(self.c.post('/api/log/action',json=payload).status_code,403)
        d=self.c.get('/api/adaptive/settings').get_json();self.assertEqual(d['difficulty'],'hard');self.assertEqual(d['ops'],['+']);self.assertEqual(d['time'],120)
        self.assertNotEqual(start(self.c),sid)
    def test_legacy_password_upgrade(self):
        import hashlib
        with closing(mod.get_db()) as conn, conn:conn.execute('UPDATE users SET password_hash=? WHERE username=?',(hashlib.sha256(b'fun123').hexdigest(),'skq001'))
        login(mod.app.test_client())
        with closing(mod.get_db()) as conn, conn:stored=conn.execute('SELECT password_hash FROM users WHERE username=?',('skq001',)).fetchone()[0]
        self.assertTrue(stored.startswith('pbkdf2:sha256:'));self.assertTrue(mod.verify_pw(stored,'fun123'));self.assertFalse(mod.verify_pw(stored,'wrong'))
    def test_parent_link_requires_verification(self):
        c=login(mod.app.test_client(),'parent1','parent123');self.assertEqual(c.post('/api/parent/link_child',json={'roll_no':'SKQ006'}).status_code,403)
    def test_zero_attempts(self):
        sid=start(self.c);r=self.c.post('/api/session/end',json={'session_id':sid,'total_attempts':0,'correct_attempts':0});self.assertEqual(r.status_code,200);self.assertEqual(r.get_json()['accuracy'],0)

if __name__=='__main__':
    try: unittest.main(verbosity=2)
    finally:TEMP.cleanup()

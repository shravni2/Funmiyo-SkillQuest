"""Offline source, SQLite analytics, and optional mocked-browser checks. No live student data."""
import argparse, ast, json, re, sqlite3, subprocess, sys, tempfile, unittest
from pathlib import Path
from contextlib import closing
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from analytics.engine import AnalyticsEngine
class Components(unittest.TestCase):
    def test_python_syntax(self):
        for p in ROOT.rglob('*.py'):
            if any(x.startswith('.') or x=='__pycache__' for x in p.relative_to(ROOT).parts):continue
            ast.parse(p.read_text(encoding='utf-8-sig'),filename=str(p))
    def test_game_js(self):
        for p in [ROOT/'static/js/adaptive_engine.js', * (ROOT/'templates/games').glob('*.html')]:
            s=p.read_text(encoding='utf-8-sig');scripts=[s] if p.suffix=='.js' else re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',s,re.S|re.I)
            for code in scripts:
                code=code.replace('{% raw %}','').replace('{% endraw %}','')
                if not code.strip():continue
                self.assertNotIn('{{',code,'Render template before checking if dynamic JS is introduced')
                with tempfile.TemporaryDirectory() as d:
                    f=Path(d)/'game.js';f.write_text(code,encoding='utf-8');subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
    def test_sqlite_analytics(self):
        with tempfile.TemporaryDirectory() as d:
            db=Path(d)/'test.db'
            with closing(sqlite3.connect(db)) as c, c:
                c.executescript((ROOT/'database/schema.sql').read_text(encoding='utf-8-sig'))
                c.execute("INSERT INTO students(roll_no,full_name,grade,section) VALUES('TEST','Synthetic','Grade 3','A')")
                for game in ('sprint','boss'):
                    cur=c.execute("INSERT INTO game_sessions(student_id,game_type,grade,ended_at,accuracy) VALUES(1,?,'Grade 3',CURRENT_TIMESTAMP,100)",(game,))
                    for _ in range(10):c.execute("INSERT INTO action_logs(session_id,student_id,action_type,reaction_time,operator_used,success) VALUES(?,1,'answer',2,'+',1)",(cur.lastrowid,))
                cur=c.execute("INSERT INTO game_sessions(student_id,game_type,grade) VALUES(1,'sprint','Grade 3')")
                c.execute("INSERT INTO action_logs(session_id,student_id,action_type,reaction_time,success) VALUES(?,1,'answer',20,0)",(cur.lastrowid,))
            engine=AnalyticsEngine(str(db));engine.analyze_student(1)
            profile=engine.get_student_profile(1);a=profile['analysis']
            self.assertEqual(a['accuracy_score'],100);self.assertEqual(a['consistency_score'],100);self.assertEqual(a['group_label'],'Advanced');self.assertEqual(engine.get_adaptive_settings(1)['difficulty'],'hard');self.assertEqual(json.loads(a['cluster_data'])['action_count'],20)
if __name__=='__main__':unittest.main(verbosity=2)

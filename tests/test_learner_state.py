import sys, unittest, sqlite3, tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from analytics.learner_state import *
class State(unittest.TestCase):
    def test_uncertainty(self):
        self.assertEqual(recommend(empty()),0)
        s=empty()
        for _ in range(25): s=observe(s,True)
        self.assertEqual(recommend(s),2)
        self.assertGreater(estimate(empty())[1],estimate(s)[1])
    def test_gate_and_cooldown(self):
        s=empty()
        for _ in range(25):s=observe(s,True)
        self.assertEqual(local_step(0,s,[(True,20)]*8,8,0)[0],0)
        self.assertEqual(local_step(0,s,[(True,2)]*8,8,0),(.5,3))
        self.assertEqual(local_step(.5,s,[(True,2)]*8,8,3),(.5,2))
        self.assertEqual(local_step(2,s,[(False,2)]*8,8,0),(1.5,3))
    def test_scope(self):
        c=sqlite3.connect(':memory:');c.executescript('CREATE TABLE game_sessions(id,student_id,grade,ended_at,game_type); CREATE TABLE action_logs(id,session_id,student_id,success,operator_used,action_type);')
        c.executemany('INSERT INTO game_sessions VALUES (?,?,?,?,?)',[(1,1,'KG','end','sprint'),(2,2,'KG','end','sprint'),(3,1,'Grade 1','end','sprint'),(4,1,'KG',None,'sprint'),(5,1,'KG','end','bubble')])
        c.executemany('INSERT INTO action_logs VALUES (?,?,?,?,?,?)',[(i,i,2 if i==2 else 1,1,'+','pop' if i==5 else 'answer') for i in range(1,6)])
        p=historical_profile(c,1,'KG',['+']);self.assertEqual(p['+']['n'],1);self.assertEqual(p['bubble']['n'],1);c.close()
if __name__=='__main__':unittest.main(verbosity=2)

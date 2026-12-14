"""Conservative skill-specific response model; no diagnostic or mastery claim."""
import math

OPS = ('+', '-', '×', '÷', 'bubble')
VERSION = 'skill-state-v1'

def empty():
    return {'a':2.0, 'b':2.0, 'n':0}

def observe(s, correct, decay=0.98):
    return {'a':2+(s['a']-2)*decay+int(bool(correct)),
            'b':2+(s['b']-2)*decay+int(not correct), 'n':s['n']+1}

def estimate(s):
    a,b=s['a'],s['b']; p=a/(a+b)
    return p, math.sqrt(a*b/((a+b)**2*(a+b+1)))

def recommend(s, uncertainty=0.75):
    p,sd=estimate(s)
    lower=p-uncertainty*sd
    return 2 if s['n']>=8 and lower>=.72 else 1 if s['n']>=4 and lower>=.50 else 0

def local_step(level, state, recent, budget, cooldown, uncertainty=.75, min_cooldown=3):
    """Return (level, cooldown); recent is a list of (correct, seconds) for one skill.
    Timing can block promotion, never demotes a slow correct learner by itself.
    """
    cooldown=max(0,cooldown-1)
    if len(recent)<4 or cooldown: return level,cooldown
    acc=sum(bool(y) for y,t in recent)/len(recent)
    times=[t for y,t in recent if y and isinstance(t,(int,float)) and math.isfinite(t) and 0<t<60]
    desired=recommend(state,uncertainty)
    if acc<.45 or (not recent[-1][0] and not recent[-2][0]):
        new=max(0,level-.5)
    elif desired>level and acc>=.75 and len(times)>=3 and sum(times)/len(times)<=budget:
        new=min(2,level+.5)
    else: new=level
    return new, min_cooldown if new!=level else cooldown

def historical_profile(conn, student_id, grade, allowed):
    """Same-grade completed actions only. Bubble is a separate compound task."""
    keys=list(dict.fromkeys([*allowed,'bubble']))
    states={op:empty() for op in keys}
    rows=conn.execute('''SELECT a.success,a.operator_used,g.game_type,a.action_type
      FROM action_logs a JOIN game_sessions g ON a.session_id=g.id AND a.student_id=g.student_id
      WHERE g.student_id=? AND g.grade=? AND g.ended_at IS NOT NULL
      ORDER BY a.id DESC LIMIT 1000''',(student_id,grade)).fetchall()
    for success,op,game,kind in reversed(rows):
        if kind not in ('pop','miss','answer','timeout','shoot','attack'): continue
        if game=='bubble': op='bubble'
        op={'*':'×','/':'÷'}.get(op,op)
        if op in states: states[op]=observe(states[op],bool(success))
    return states

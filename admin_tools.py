"""Offline maintenance for a trusted database administrator. Never expose as a web route."""
import argparse, getpass, os, sys
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--repo',type=Path,required=True);p.add_argument('--db',type=Path,required=True)
sub=p.add_subparsers(dest='operation',required=True);a=sub.add_parser('create-admin');a.add_argument('--username',required=True);a.add_argument('--name',required=True)
a=sub.add_parser('link-parent');a.add_argument('--parent',required=True);a.add_argument('--roll',required=True);a.add_argument('--verified',action='store_true',required=True,help='Confirm school verified guardianship and authorization offline')
a=p.parse_args();os.environ['SKILLQUEST_DB_PATH']=str(a.db.resolve());sys.path.insert(0,str(a.repo.resolve()));import app
if a.operation=='create-admin':
    if not a.db.exists():
        if os.environ.get('SKILLQUEST_HTTPS')!='1':raise SystemExit('Initialize a new protected DB using SKILLQUEST_HTTPS=1 and a persistent SECRET_KEY before creating the admin')
        app.init_db()
    password=getpass.getpass('New administrator password (12+ characters): ')
    if len(password)<12 or password!=getpass.getpass('Repeat password: '):raise SystemExit('Password too short or mismatch')
    with app.get_db() as conn:conn.execute('INSERT INTO users(username,password_hash,role,full_name) VALUES(?,?,?,?)',(a.username,app.hash_pw(password),'admin',a.name))
    print('Administrator created.')
else:
    if not a.db.is_file():raise SystemExit('Database not found')
    with app.get_db() as conn:
        conn.execute('BEGIN IMMEDIATE')
        parent=conn.execute("SELECT id,school_id FROM users WHERE username=? AND role='parent' AND is_active=1",(a.parent,)).fetchone()
        student=conn.execute('SELECT id,parent_id,school_id FROM students WHERE roll_no=?',(a.roll,)).fetchone()
        if not parent or not student or not parent['school_id'] or parent['school_id']!=student['school_id']:raise SystemExit('Parent and student must exist in the same school')
        if student['parent_id'] and student['parent_id']!=parent['id']:raise SystemExit('Existing parent link; review manually')
        conn.execute('UPDATE students SET parent_id=? WHERE id=?',(parent['id'],student['id']))
    print('Verified link saved.')

# Setup and hosting guide

## Local development

From the project directory in PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe tests\test_components.py
.\.venv\Scripts\python.exe tests\test_integration.py --repo .
.\.venv\Scripts\python.exe app.py
```

Visit http://127.0.0.1:5000. If a database already exists, keep it and back it up before making schema changes. Do not delete it to troubleshoot errors. Default accounts are for local development only.

## PythonAnywhere demonstration deployment

In a Bash console on the host, clone the repository and create a Python 3.12 virtual environment (if supported by the account's system image):

```bash
cd ~
git clone https://github.com/shravni2/Funmiyo-SkillQuest.git
cd Funmiyo-SkillQuest
mkvirtualenv --python=python3.12 skillquest
pip install -r requirements.txt
mkdir -p ~/.skillquest
chmod 700 ~/.skillquest
# Only generate a new key if one does not already exist.
if [ ! -f ~/.skillquest/secret_key ]; then
  (umask 077; python -c 'import secrets; print(secrets.token_hex(32))' > ~/.skillquest/secret_key)
fi
export SECRET_KEY="$(cat ~/.skillquest/secret_key)"
export SKILLQUEST_HTTPS=1
export SKILLQUEST_DB_PATH="$HOME/.skillquest/skillquest.db"
python -c 'from app import init_db; init_db()'
python admin_tools.py --repo . --db "$SKILLQUEST_DB_PATH" create-admin --username skillquestadmin --name 'SkillQuest Administrator'
```

Create the web app using Manual configuration, with the same Python version as the virtual environment. Set the source/working directory to `/home/YOUR_USERNAME/Funmiyo-SkillQuest` and the virtualenv to `/home/YOUR_USERNAME/.virtualenvs/skillquest`.

Configure the WSGI file:

```python
import os
import sys
from pathlib import Path

home = Path.home()
project = home / 'Funmiyo-SkillQuest'
private = home / '.skillquest'
os.environ['SECRET_KEY'] = (private / 'secret_key').read_text().strip()
os.environ['SKILLQUEST_HTTPS'] = '1'
os.environ['SKILLQUEST_DB_PATH'] = str(private / 'skillquest.db')
sys.path.insert(0, str(project))
from app import app as application
```

Map `/static/` to `/home/YOUR_USERNAME/Funmiyo-SkillQuest/static` in the Web settings. Enable Force HTTPS and reload the application. Use fictional accounts for demonstration. Verify sign-in, all games, progress saving, dashboard permissions and persistence after reload. For updates, pull the latest main branch in the host's console and reload the app.

Free hosting quotas and available Python versions may change. A public demonstration is not a production deployment. Review dependencies, authentication, authorization, CSRF, XSS, rate limiting and child-data privacy before any wider rollout. Keep secrets and databases private; never put them in the repository. Back up the persistent database securely.

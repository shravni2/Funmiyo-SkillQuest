# Funmiyo SkillQuest

**Play. Practice. Progress.**

Funmiyo SkillQuest is a browser-based mathematics learning platform for children from Kindergarten through Grade 5. It combines four interactive games with personalized difficulty, individual progress tracking and dedicated tools for teachers, parents and school administrators.

## Games

| Game | How to play |
| --- | --- |
| Bubble Math Shooter | Aim and match number bubbles to make the target using arithmetic. |
| Math Blaster | Solve equations and fire at incoming enemies. |
| Math Sprint | Answer 20 questions to accelerate your racing car. |
| Boss Battle | Combine number tiles and use correct arithmetic to attack bosses. |

Choose **Smart (adaptive), Easy, Medium or Hard** before starting any game. Smart mode adjusts the challenge according to recent correctness and response time; the other modes use fixed difficulty settings. Available arithmetic operations are limited by grade.

## Platform features

- Game-first student hub, replay controls, stars and personal progress.
- Responsive Canvas gameplay, touch controls, keyboard shortcuts where applicable, and visible save feedback.
- Student performance dashboards with accuracy, response-time and skill trends.
- Teacher tools for monitoring learners and viewing performance groups.
- Parent access to linked children's progress.
- Administrator tools for school, account and curriculum configuration.
- Role-based authorization, salted password hashing and SQLite persistence.

### Default curriculum

| Grade | Operations | Base maximum | Base time |
| --- | --- | ---: | ---: |
| KG | + | 5 | 120 s |
| Grade 1 | + | 10 | 100 s |
| Grade 2 | +, − | 20 | 90 s |
| Grade 3 | +, − | 50 | 80 s |
| Grade 4 | +, −, × | 99 | 70 s |
| Grade 5 | +, −, ×, ÷ | 100 | 60 s |

These are default curriculum settings; school configuration and game-specific difficulty can change gameplay parameters.

## Technology

Python / Flask · SQLite · HTML5 Canvas · JavaScript · CSS · Chart.js

The browser handles game rendering and live difficulty adjustments. Flask manages authenticated sessions and application APIs, while the analytics module summarizes stored gameplay for role-specific dashboards.

## Getting started

Python 3.12 is recommended. Node.js is required for JavaScript component checks, not for ordinary gameplay.

```bash
git clone https://github.com/shravni2/Funmiyo-SkillQuest.git
cd Funmiyo-SkillQuest
```

**Windows (PowerShell)**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

**Linux / macOS**

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open <http://127.0.0.1:5000>. A fresh local development database is initialized automatically. For a local demonstration only, the seeded student account is `skq001` (password `fun123`). Never expose the seeded development accounts or database on a public server.

## Project layout

```text
app.py                       Flask application and API routes
admin_tools.py               Offline administrator utilities
analytics/engine.py          Student analytics and recommendations
database/schema.sql          SQLite schema
static/css/global.css        Shared interface styling
static/js/adaptive_engine.js Shared adaptive difficulty controller
templates/                   Login, game hub, games and dashboards
tests/                       Application and browser checks
Procfile                     WSGI startup command
requirements.txt             Python dependencies
```

## Testing

From the project root, using the virtual environment's Python:

```bash
python tests/test_components.py
python tests/test_integration.py --repo .
```

Optional browser smoke checks (mocked API responses):

```bash
pip install playwright
python -m playwright install chromium
python tests/test_browser_mock.py
```

## Hosting

Use a WSGI host with persistent storage for SQLite, such as PythonAnywhere for a small demonstration. Set `SECRET_KEY` to a strong persistent secret, `SKILLQUEST_HTTPS=1` behind HTTPS, and `SKILLQUEST_DB_PATH` to a private persistent database path. Initialize a fresh database using `from app import init_db; init_db()` before serving traffic, then create an administrator with `admin_tools.py`. See [START_HERE.md](START_HERE.md) for setup and deployment details.

Do not deploy real student records or use this as a production school service before a security, dependency and privacy review. Keep database files, credentials and private backups out of Git.

## Developer

Developed by [Shravni Kale](https://github.com/shravni2).

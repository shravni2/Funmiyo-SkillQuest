# SkillQuest — Game-first usability update

Apply this overlay to the **previous merged project**, not to an older checkout.
Stop the development server, back up your project privately, and extract the ZIP into the existing project root. Do not run `apply_update.py` again. This ZIP contains only changed files (including the Windows-safe component and integration tests). Database files, `.git`, research results and the previous paper are not replaced.

## Changes
- Student login now redirects to `/student/hub`; games are above progress. Leaderboard remains optional, collapsed and lazy-loaded. Student progress uses neutral language, links directly to the games and removes invented 50/50 radar values.
- Every game opens an accessible difficulty chooser. Smart/adaptive is selected by default, but the student explicitly starts the session. Easy, Medium, Hard are available in all four games. The chosen mode is sent to the session API before gameplay starts. Mid-round mode changes require starting a fresh round and discarding the incomplete session. The adaptive HUD updates after every recorded action and no longer obscures the mode chooser.
- Larger mobile controls, visible keyboard focus, 1–4 shortcuts for multiple-choice games, improved replay and result controls, save status and start retry. Leaving an unfinished game prompts for confirmation. Result overlays are inaccessible until shown. Rendering loops stop at the end of games.
- Bubble: centered board, responsive radius, click-to-aim, replay after timeouts, target and loaded bubble chosen together using exposed board cells when possible. Easy/medium hints identify a potential neighboring number. The preview now shows the current loaded bubble rather than a randomly chosen next bubble. This improves potential solvability; it is not a proof of physical reachability for every board.
- Blaster: preserve current equation until answered or its enemy disappears; nonnegative distractors; reset movement on window blur. Sprint: corrected lanes/progress sizing and completes 20 questions even if a car reaches the finish earlier. Boss: fixed difficulty presets now affect attack interval, damage, operand range and stage timer; explicit Attack confirmation, clearable choices, disabled used tiles, empty-combo reset.
- No change to classification thresholds or adaptive promotion/demotion thresholds. New gameplay changes should be described accurately in the manuscript and documented as a new version if running real student studies.

## Local verification
```
.\.venv\Scripts\python.exe tests\test_components.py
.\.venv\Scripts\python.exe tests\test_integration.py --repo .
.\.venv\Scripts\python.exe research\run_benchmarks.py --repo . --out research\local_results
.\.venv\Scripts\python.exe app.py
```
Optional browser tests (mocked APIs, no student data):
```
.\.venv\Scripts\python.exe -m pip install playwright
.\.venv\Scripts\python.exe -m playwright install chromium
.\.venv\Scripts\python.exe tests\test_browser_mock.py
```
Browser test checks each of 4 games × 4 modes at 1280×900 and 390×844: no premature start, selected mode transmitted, adaptive recommendation loaded, one sample action, result save/failure message, mobile start retry; plus both hub layouts. These are not full playthroughs. Real Flask tests remain to be run locally. No general pause/resume or offline score recovery is implemented; those would require separate timer and persistence changes.

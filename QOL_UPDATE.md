# Gameplay and usability updates

- Student sign-in opens the game hub, with four games above progress summaries and an optional collapsed leaderboard.
- All games have a pre-round Smart, Easy, Medium and Hard selector. A new round is required to change modes. Smart mode updates difficulty as the player answers.
- Larger touch targets, visible keyboard focus, number-key shortcuts in multiple-choice games, improved replay, start retry and visible save status.
- Bubble Math: responsive centered board, improved target selection and hints, clear loaded bubble preview and replay controls.
- Math Blaster: stable active questions, nonnegative distractors and movement reset when the window loses focus.
- Math Sprint: improved lanes and feedback, with all 20 questions playable even if an opponent finishes first.
- Boss Battle: explicit attack confirmation, clearable number selection, disabled used tiles and difficulty-dependent gameplay.
- Student progress uses neutral language and real recorded data; progress remains available if chart loading fails.

## Verification

Run the component and integration tests in `tests/`. Optional browser smoke checks exercise the mode chooser, a sample gameplay action and result saving with mocked APIs. Complete playthroughs and physical touchscreen testing remain useful before a wider rollout.

# Improvements to the reviewer

The reviewer proposes changes to how it reviews once it has enough evidence (a pattern seen 3+ times, a serious miss, or your direct feedback). Under each proposal write APPROVE, REJECT or PARK until <date/event>. Add a reason if you like; rejections with reasons teach it the most. Approved changes are applied as their own commit; write 'roll back #n' to undo one.

## Open

### #1 Add journeys for Important entries and for recovery / changing the master password   (opened 2026-11-28)
Noticed: big parts of the app that protect his money passwords and his way back in have no step list, so each run I test them ad hoc and could miss a regression.
Evidence: REVIEW_LOG.md Signals > Drift, 3 sightings (run 1, run 2, run 3); real gap found there in issue #16.
Change: e2e/journeys/ - add two new files (nothing removed):
- `07-important-entries.md`: unlock with master password and check Important opens too; copy an Important password; tap "Lock now" and check Important names vanish and the bar says locked; search an Important name while locked and use "Look in Important too"; save a new Important entry while locked (expect the password ask); leave the app under a minute and over a minute (browser clock) and check it stays open / locks; edit an Important entry for 3+ minutes. Watch for: losing typing, any Important name or password visible while locked.
- `08-recovery-and-master-password.md`: set up 10 recovery questions with fake answers; lock; "Forgot it?" with 8 right answers (try different capitals) and expect to get in and be offered a new master password; try with only 7 right and expect a calm refusal; change the master password in Settings, lock, and check the old one fails and the new one works; check the emergency kit is offered again afterwards. Watch for: whether he understands the warnings, how long the setup wait feels, any dead end.
Expected effect: every run checks the two areas where a mistake costs the most (money passwords, getting locked out).
Risk: runs take a few minutes longer (recovery setup runs 45 slow key checks).
Decision: APPROVE / REJECT / PARK until <date or event>
Reason (optional):

### #2 Refresh the four oldest journeys to match the app as it is now   (opened 2026-12-01)
Noticed: journeys 01-04 were written before the redesign and the new-device path, so I keep walking them "by hand" around steps that no longer exist, and I found a real gap each time I did.
Evidence: REVIEW_LOG.md Signals > Drift: run 10 (journey 04, found #46), run 11 (journey 03, found #48), run 12 (journeys 01-02, found #50) (3 times).
Change: e2e/journeys/ - edit four files, keeping every existing check that still applies:
- `01-first-setup.md`: after "Create my vault" expect the recovery questions screen (try "Skip for now"), then the emergency kit with "Print" as the main button, then the empty list. Add: "Open with empty storage as a new phone would, and check 'Get my vault from Google Drive' can be found without scrolling."
- `02-unlock.md`: remove "whether the show/hide control is there" (removed on purpose, his choice); add "type the right password in capitals: expect a calm refusal" and "if Face ID is set up, its button shows first".
- `03-add-and-edit.md`: start with the kind picker; notes are added on the item page, not the form; add "move an item between Everyday and Important and check notes and documents stay"; add "press Return halfway through the form".
- `04-search-and-copy.md`: replace Show/Hide with "tap the dots to see it large"; add "Return in search copies the best match (read the clipboard)", "Copy button on each row", "search a username shared by several items", "search an Important name while Important is locked".
Expected effect: the journeys test the app he actually uses, so a regression in everyday copying, adding or getting back in on a new phone is caught every run, not only on deep-pass days.
Risk: runs take a few minutes longer.
Decision: APPROVE / REJECT / PARK until <date or event>
Reason (optional):

### #3 Quieter runs while nothing is changing   (opened 2026-12-04)
Noticed: the app hasn't changed for three days and nothing I've raised has had an answer yet, but I still do a full deep pass and send a full digest every four hours. That piles up: a new issue most runs, and a log-only pull request each run that has to be merged in order (14 of them now). It's more to read than you can get to, and the important things get buried.
Evidence: REVIEW_LOG.md Signals > Noise (run 8, run 26); runs 13-26 all "nothing new" (13 times).
Change: .claude/agents/ux-reviewer.md - "Every run" step 2, before -> after:
- Before: "If nothing changed, do a deeper pass on one top job you have covered least, and keep the digest to three lines."
- After: "If nothing changed, do a deeper pass on one top job you have covered least, and keep the digest to three lines. If nothing has changed **and** Dhruv hasn't answered anything since the last deep pass, do at most one deep pass a day (the first run after 7 AM Central). On the other runs, only check for changes and answers, don't push anything, and make the digest one line ("Nothing new; waiting on you for: ...")."
Expected effect: one useful digest a day instead of four while you're busy elsewhere; fewer pull requests and issues stacking up; full speed again the moment the app changes or you answer something.
Risk: a quiet day finds fewer new problems (about one deep pass a day instead of four).
Decision: APPROVE / REJECT / PARK until <date or event>
Reason (optional):

### #4 Raise likely iPhone-only breaks as issues, not just log notes   (opened 2026-12-15)
Noticed: in run 64 I measured why Face ID unlock would fail on his iPhone once Google Drive was connected, but because I couldn't confirm it on a real iPhone I wrote it in the log only. He then hit exactly that on his phone, and the builder had to find it again (PR #148).
Evidence: REVIEW_LOG.md run 64 and run 71; Signals > Missed (1 time, serious: a top job broken on his main device).
Change: .claude/agents/ux-reviewer.md - "Every run" step 5, add one bullet after "Bigger ideas: ...":
- Before: (no such bullet)
- After: "- If you find a likely cause for a top job breaking on his real devices (iPhone / Safari) but can't confirm it here, still open a `reviewer` issue, titled "Check on your phone: ...", saying what to look for and what the builder would change. Don't leave it in the log only."
Expected effect: a phone-only break reaches the builder before he runs into it, not after.
Risk: a few issues that turn out fine on the real phone (they say up front they're unconfirmed).
Decision: APPROVE / REJECT / PARK until <date or event>
Reason (optional):

### #5 Check the whole log before picking a quiet-run topic, and stop after two repeats   (opened 2026-12-20)
Noticed: on quiet runs I pick a "never walked" topic, but three times now I walked something an earlier run had already covered, because I only checked the topic headings. After 90 runs almost every everyday job has been walked.
Evidence: REVIEW_LOG.md Signals > Noise (run 75, run 90); run 74 repeated run 57, run 75 repeated run 42, run 90 repeated run 41 (3 times).
Change: .claude/agents/ux-reviewer.md - "Every run" step 2, add after "...keep the digest to three lines.":
- After: "Before picking that topic, search all of REVIEW_LOG.md (Findings and What works well too, not only the Topic lines) and the open `reviewer` issues for its key words. If two candidate topics turn out to be already walked, skip the deep pass and say so in the digest."
Expected effect: no more repeated walks dressed up as new; quiet runs get shorter and say honestly that there's nothing new to look at.
Risk: a quiet run may end with no deep pass at all. If the app changes, full reviews resume straight away.
Decision: APPROVE / REJECT / PARK until <date or event>
Reason (optional):

## Applied
_(none yet)_

## Rejected
_(none yet)_

## Parked
_(none yet)_

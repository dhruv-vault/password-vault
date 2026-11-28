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

## Applied
_(none yet)_

## Rejected
_(none yet)_

## Parked
_(none yet)_

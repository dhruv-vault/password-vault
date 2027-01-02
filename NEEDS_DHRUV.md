# Needs Dhruv

Answer under each question; the next run applies your answer and moves it to the log. You can also leave feedback on how the reviewer is reviewing here.

A one-word answer is fine (for example "A" or "go with your pick").

## Open questions

### 1. The emergency kit talks about Google Drive before your vault is in Drive   (asked 2026-11-28, updated 2026-11-29)
Right after you create a vault, the app asks you to print the emergency kit. The kit says "Tap Get my vault from Google Drive". That button now exists, but your vault only gets into Drive after you tap "Connect Google Drive", so a kit printed at setup can still send you to an empty Drive on a new phone. (Details: issue #13.)
- **A.** Keep showing the kit at setup, but until Drive is connected make it say "this vault is only on this device for now", and remind you to print a fresh kit once Drive is connected. **(my pick: you're never without a kit, and it's never wrong)**
- **B.** Don't show the kit at setup until Google Drive is connected.
- **C.** Leave it as it is.

Your answer:

### 2. How do you want my small fixes?   (asked 2026-11-30)
I've opened six small-fix suggestions (PRs #29, #30, #31, #39, #41, #42, plus one today). None has been looked at yet, which is fine, but they're starting to pile up, and the last four are chained so they have to go in order.
- **A.** Keep going as now, and I'll stop at 8 waiting; after that I only describe new fixes here until some are merged. **(my pick: you keep the before/after pictures, without an endless pile)**
- **B.** Merge them all in one go: say "merge reviewer fixes" to the builder and it can take them in order.
- **C.** Stop opening PRs; just list fixes in the digest and the builder picks them up.

Your answer:

### 3. Your old master password still opens the older backup copies in Google Drive   (asked 2026-12-02)
I changed a test vault's master password and then tried the old one on a backup copy from before the change: it opened, with everything that was in it at the time. The same goes for old recovery answers. So if you ever change your master password because you think someone saw it, anyone who also gets into your Google account could still open the older copies with the old password, until those copies are cleared out (the app keeps the last 12). The app doesn't tell you this. (Issue #66; the details are only here.)
Related (found 2026-12-03, issue #73): any of your devices that hasn't synced since the change also still opens with the old password, until you next open it while online.
- **A.** When you change the master password or recovery questions, the app also changes the lock on the backup copies in Drive, so the old one stops working everywhere, and says so in one line. **(my pick: it does what you'd expect when you change a password)**
- **B.** Leave the backups as they are, but say it plainly on the Change master password screen, with a button to delete the older backups if you want to.
- **C.** Leave it as it is (it's already noted as a known limit in the builder's notes).

Your answer:

### 4. Update one of the tools the app is built with   (asked 2026-12-25)
The tool that assembles the app (called Vite, think of it as the workbench, not the product) has a published safety warning marked "critical". Your published app and your passwords aren't affected: the problem is in a part that only runs while someone is building the app, and only if that part is opened up to the network, which our instructions don't do. The fixed version has been waiting since 28 November as PR #21. I tried it on a scratch copy of today's app: all 215 tests pass and the warning goes away.
- **A.** Tell the builder "merge PR #21". **(my pick: small, tested, and it clears the warning)**
- **B.** Leave it until the builder next works on the app, and do it then.

Your answer:

## Security notes (details kept out of the public issues)

### For issue #116 (borrowed computer / old device)   (2026-12-10)
No answer needed; this is just the "why". A locked copy left on a borrowed or sold device can be copied and guessed at offline for as long as someone likes, with no limit on tries. A long master password makes that hopeless; a weak one (issue #100) doesn't. The fix in #116 ("Remove the vault from this device") closes it. If you used Vault on anyone else's computer before then, clearing that browser's website data for the vault's address removes it.

### For issue #185 (Translate this page)   (2026-12-21)
No answer needed; this is just the "why". Apple says that when you accept a translation, Safari sends the page's full text to Apple's servers. With an item open, that would include the username, notes and any password you've tapped "Show" on (not one still shown as dots). Until it's fixed, just don't use "Translate" while Vault is open.

### For issue #197 (easy recovery answers)   (2026-12-23)
No answer needed; this is just the "why". The questions can be read by anyone who has a copy of your locked vault, and they can try answers for as long as they like. Ten different, hard-to-guess answers make that slow going; ten easy or repeated ones would fall quickly, however good your master password is. If you rushed your own answers, you can redo them now under Settings, "Change recovery questions".

### For issue #238 ("Lock now" on the Mac)   (2026-12-29)
No answer needed; this is just the "why". When Important locks while another item is open beside the list, the Important rows stay on screen and their Copy buttons still copy the password, without asking for the master password. It needs someone at your unlocked Mac or tablet; nothing leaves the device. Until it's fixed, use the main **Lock** button at the top when you step away from the Mac: that one clears everything.

### For issue #240 (the Mac's clipboard history)   (2026-12-30)
No answer needed; this is just the "why". If your Mac keeps a clipboard history, anyone at your unlocked Mac could open that list and may see passwords you copied earlier, even with Vault locked. I couldn't confirm it without a Mac. To be safe now, clear the list and switch it off under System Settings, Spotlight, "Results from Clipboard".

### For issue #244 (master password left typed on the unlock screen)   (2026-12-30)
No answer needed; this is just the "why". If you type your master password and get called away before tapping Unlock, anyone who picks up that unlocked phone or Mac can tap the button and be in, Important items included. With recovery answers left typed it's worse, because the next screen lets them choose a new master password. It needs someone at your device; nothing leaves it. Until it's fixed, finish unlocking or close the app before you walk off.

### For issue #256 (Command-S on the Mac)   (2027-01-01)
No answer needed; this is just the "why". If you press Command-S and accept the browser's box, it saves a copy of the page as an ordinary, unlocked file. In my test copy of the page, the username and notes were readable, and so was the password if "Show" had been tapped (not one still shown as dots). I tested this in Chrome's engine, not Safari. Until it's fixed, use the **Save** button, and if you ever saved a page from Vault, delete that file and empty the Trash.

### For issue #258 (Vault's web address on the emergency kit)   (2027-01-01)
No answer needed; this is just the "why". Without the dash, the address belongs to whoever picks that name, not to you. A page there could be made to look like Vault and ask for your master password. I have no sign that anyone has done this. On a new phone, check the address has both dashes before you type your master password: `https://dhruv-vault.github.io/password-vault/`.

### For issue #260 (recovery questions can't be turned off)   (2027-01-01)
No answer needed; this is just the "why". If someone close to you learns or can guess 8 of your answers, changing the master password doesn't shut them out, because the questions keep working. If that ever worries you, use Settings, "Change recovery questions", and replace every question and answer with something nobody could guess. Backup copies made in Google Drive before that change still open with the old answers (question 3 above).

## Feedback on the reviewer
_(write anything here, e.g. "too picky about wording", "look harder at the phone")_

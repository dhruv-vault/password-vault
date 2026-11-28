# User journeys

Plain-English step lists, one per top job. The reviewer walks these in a headless browser (Playwright) every run, at a Mac-size window (1280x800) and an iPhone-size window (390x844), taking screenshots of anything that goes wrong.

Why plain English and not Playwright scripts: the project keeps dependencies to the absolute minimum (CLAUDE.md security rule 4), so we don't add a test library just for the reviewer. Cloud sessions already have Playwright installed, so the reviewer drives the browser directly from these steps.

Rules for every journey:
- Fresh browser profile (empty storage) unless the journey says otherwise.
- Fake data only. Master password for test vaults: `Fake-Master-Pass-2026`. Example entry: name `Demo Bank`, website `demo-bank.example`, username `jane.doe@example.com`, password `Fake-Pass-123!`.
- A journey **passes** only if a non-technical person could finish it without help. Note every hesitation, unclear word, or moment of "did that save?".
- If a step refers to a feature that isn't built yet on the branch under review, mark it "not built yet" and move on.

The reviewer adds or changes journeys only through proposals Dhruv approves in IMPROVEMENTS.md.

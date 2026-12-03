---
name: Parked mobile Expo versions
description: User scope for Expo dependency versions in the Bonsai Journal mobile artifact.
---

Treat mobile Expo dependency version updates and compatibility-warning cleanup as parked. Do not change Expo package versions unless the user explicitly resumes that work.

**Why:** The user said on December 3, 2026, that the mobile Expo version is parked and should be ignored from now on.

**How to apply:** Keep Expo version notices out of scope when handling other project work. Do not confuse version warnings with separate mobile build errors; only investigate or change those when the user asks to continue mobile publishing work.

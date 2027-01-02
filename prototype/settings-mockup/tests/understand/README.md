# Understanding test

Fresh agents (Sonnet 5.5, medium) saw only pictures and answered questions about what a Bot may do. The right answers come from the real code, see `../../list/parts/safety-truth.md`. Agents are not people, so read this as a signal.

Current app pictures use the web build on sample data, with the texts of the desktop-only website logins put in. That makes its result less exact.

| Round | Design | Right answers | Certainty (1 to 5) |
|---|---|---|---|
| 1, 10 questions | Version A, chosen (`kite`) | 10/10, 10/10 | 4.7, 4.7 |
| 1 | Version B (`lamp`) | 10/10, 10/10 | 4.4, 4.1 |
| 1 | Version C (`moss`) | 10/10, 10/10 | 4.4, 4.5 |
| 1 | Current app (`reed`) | 6/10, 6/10 | 2.7, 3.3 |
| 2, 20 questions | Finished design (`elm`) | 20/20, 20/20 | 4.8, 4.8 |
| 2 | Current app (`oak`) | 10/20, 8/20 | 2.5, 2.4 |
| 3, after council round 2 | Finished design (`elm`) | 20/20, 20/20 | 4.8, 4.8 |
| 4, after council round 3 | Finished design (`elm`) | 20/20, 20/20 | 4.8, 4.8 |
| 5, after council round 4 | Finished design (`elm`) | 20/20, 20/20 | 4.8, 4.8 |
| 6, after council round 5 | Finished design (`elm`) | 20/20, 20/20 | 4.5, 4.7 |

No wrong answer on the new pages. All misses on the current app are "cannot tell". Between the rounds, two doubts were fixed: a Never ask rule about spending now says that it still asks, and saved logins are called "Logins for you only".

Count again: `python3 grade.py round2` (round 1 holds questions 1 to 10 only).

# Lessons

- If a UI motion requirement says users should notice a pulse or breathing cue, tune it for perception in the running app, not just code correctness or static screenshots. Capture multiple frames and make the delta obvious enough at normal viewing distance.
- When tuning circular segmented UI, verify the lowest and highest segment counts. A gap that solves high-count overlap can look oversized when there are only two segments.
- For dense circular progress rings, rounded stroke caps can make segments read like pills and exaggerate gaps. Test flat caps when the UI should feel precise and dial-like.
- If a user asks for "smooth corners" on arc segments, prefer filled arc paths with `cornerRadius` over SVG stroke caps. Stroke caps are all-or-nothing and cannot express a small radius.

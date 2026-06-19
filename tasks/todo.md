# Todo

- [x] Confirm stamina ring geometry and current dirty state
- [x] Patch ring gap math and peak-level rendering
- [x] Verify levels 4, 5, 7, and 9 in browser/Playwright
- [x] Run lint

## Notes

Root cause: segmented SVG strokes use round caps, but the current gap shrinks as required reps increase. At 5+ segments the cap extension consumes the gap, so segments visually touch.

## Review

- Fixed the ring to use a constant physical centerline gap.
- Rendered peak as one continuous ember ring instead of fake progression segments.
- Verified levels 4, 5, 7, and 9 with Playwright screenshots.
- Ran `npm run lint`.

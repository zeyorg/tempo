# TEM-182 Premium Analytics

- [x] TEM-172: premium Trends return-rate line chart, weekly points, 0-100% axis, locked free state, <3 week placeholder, token colors, weekly `getUrgeInsights()` aggregation.
- [x] TEM-173: premium Trends average duration row, 4 weeks ago vs this week, locked free state, <4 week placeholder, sub-60s excluded.
- [x] TEM-174: premium WeeklyGraph arrows, 7-day paging, current week default, free users static, no-data placeholder, cap at earliest session, day tap preserved.
- [x] TEM-175: premium Commitment card, reads `trainingFrequency`, counts last 4 weeks meeting threshold, locked free state, no-goal fallback, reuse existing card.
- [x] Verify: lint, tests, mobile web visual/behavior check at 375x812.

## Review

- Reused existing analytics cards, paywall sheet, `react-native-svg`, and weekly graph instead of adding a chart library.
- Verified with `npm run lint`, `npm test`, and `npx playwright test tests/verify-TEM-182.spec.ts`.

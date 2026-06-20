# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests\verify-devtools-log.spec.ts >> devtools buildLoggedRep stamps current time
- Location: tests\verify-devtools-log.spec.ts:7:5

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('tab', { name: /reps/i })

```

# Page snapshot

```yaml
- generic [ref=e11]:
  - generic [ref=e13]:
    - generic [ref=e16]: Focus is a muscle. Train it like one.
    - generic [ref=e17]: Tempo counts the comeback, not the clock.
  - button "Let's go →" [ref=e18] [cursor=pointer]:
    - generic [ref=e19]: Let's go →
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import * as fs from 'fs';
  3  | 
  4  | const PORT = 52595;
  5  | const URL = `http://localhost:${PORT}`;
  6  | 
  7  | test('devtools buildLoggedRep stamps current time', async ({ page }) => {
  8  |   await page.setViewportSize({ width: 375, height: 812 });
  9  |   await page.goto(URL, { waitUntil: 'networkidle' });
  10 | 
  11 |   const beforeTime = Date.now();
  12 | 
  13 |   // Inject a rep directly by finding onLogRep in the React fiber tree
  14 |   const injected = await page.evaluate(() => {
  15 |     // Walk React fiber tree looking for onLogRep prop
  16 |     function walkFiber(fiber: any): any {
  17 |       if (!fiber) return null;
  18 |       if (fiber.memoizedProps?.onLogRep) return fiber.memoizedProps.onLogRep;
  19 |       return walkFiber(fiber.child) || walkFiber(fiber.sibling);
  20 |     }
  21 |     // Get root fiber
  22 |     const root = document.querySelector('[data-reactroot]') || document.body.firstElementChild;
  23 |     let fiberKey = Object.keys(root as any).find(k => k.startsWith('__reactFiber') || k.startsWith('_reactInternals'));
  24 |     if (!fiberKey) {
  25 |       // Try finding via React root
  26 |       const possibleRoots = document.querySelectorAll('div');
  27 |       for (const el of possibleRoots) {
  28 |         fiberKey = Object.keys(el as any).find(k => k.startsWith('__reactFiber') || k.startsWith('_reactInternals'));
  29 |         if (fiberKey) {
  30 |           const fn = walkFiber((el as any)[fiberKey]);
  31 |           if (fn) {
  32 |             fn({ durationMinutes: 5, outcome: 'clean', urges: 0, mode: 'Moderate', depth: 'Deep' });
  33 |             return true;
  34 |           }
  35 |         }
  36 |       }
  37 |       return false;
  38 |     }
  39 |     const fn = walkFiber((root as any)[fiberKey]);
  40 |     if (!fn) return false;
  41 |     fn({ durationMinutes: 5, outcome: 'clean', urges: 0, mode: 'Moderate', depth: 'Deep' });
  42 |     return true;
  43 |   });
  44 | 
  45 |   console.log('Rep injected via React fiber:', injected);
  46 | 
  47 |   // Navigate to REPS tab
> 48 |   await page.getByRole('tab', { name: /reps/i }).click();
     |                                                  ^ Error: locator.click: Test timeout of 30000ms exceeded.
  49 |   await page.waitForTimeout(500);
  50 | 
  51 |   const screenshot = await page.screenshot();
  52 |   fs.writeFileSync('mobile/tests/devtools-log-verify.png', screenshot);
  53 | 
  54 |   const bodyText = await page.evaluate(() => document.body.innerText);
  55 |   console.log('Body text:', bodyText.substring(0, 800));
  56 | 
  57 |   // Should show Today section with at least one rep
  58 |   expect(bodyText).toMatch(/today|Today/i);
  59 | 
  60 |   // Verify the rep's endTime is close to current time (within 30s of beforeTime)
  61 |   if (injected) {
  62 |     const repTime = await page.evaluate(() => {
  63 |       // Check AsyncStorage for the stored sessions
  64 |       const stored = localStorage.getItem('userState');
  65 |       if (!stored) return null;
  66 |       const state = JSON.parse(stored);
  67 |       const sessions = state?.sessions || [];
  68 |       if (!sessions.length) return null;
  69 |       const latest = sessions[sessions.length - 1];
  70 |       return { endTime: latest.endTime, startTime: latest.startTime, durationSeconds: latest.durationSeconds };
  71 |     });
  72 |     console.log('Latest rep from storage:', repTime);
  73 |     if (repTime) {
  74 |       const endTimeDiff = Math.abs(repTime.endTime - Date.now());
  75 |       console.log(`endTime is ${endTimeDiff}ms from now (should be < 30000ms)`);
  76 |       expect(endTimeDiff).toBeLessThan(30000);
  77 |     }
  78 |   }
  79 | });
  80 | 
```
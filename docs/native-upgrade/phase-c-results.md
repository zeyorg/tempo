# Phase C — Expo UI evaluation

## Emergency urge sheet: adopted

- Replaced the custom `DraggableSheet` presentation with `@expo/ui/community/bottom-sheet`.
- The existing React Native content, Tempo colors, countdown, route selection, and save callbacks remain unchanged.
- SwiftUI now owns the iOS presentation, backdrop, drag indicator, and swipe-to-dismiss gesture.
- The sheet passes `paper-lift` (`#fbfaf7`) through `backgroundStyle`; Expo UI 57's iOS wrapper converts that color to SwiftUI's `presentationBackground`.

## Settings switches: adopted

- Replaced the hand-built animated track and thumb used by the four Feedback settings with the universal `@expo/ui` `Switch`.
- Existing preference update callbacks remain unchanged, so persistence behavior is unchanged.
- The iOS switch uses Tempo's sage tint; other platforms use their native switch styling.

## Verification

- `npm run lint`: pass
- `npm test`: pass
- `npx expo-doctor`: 20/20 checks pass
- `npx expo export --platform web`: pass
- EAS iOS preview build: pass ([build ede9d356](https://expo.dev/accounts/tempo-app/projects/tempo/builds/ede9d356-c28a-46f6-846c-201bf1647038))
- Physical-device checklist: open and dismiss Emergency urge by swiping, save one urge, toggle all four Feedback settings, leave Settings, return, and confirm their states persist.

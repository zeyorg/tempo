import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { getFocusTankCapacityFill } from '../src/shared/lib/focusTankBreakdown';

declare const test: (name: string, fn: () => void) => void;

const read = (relativePath: string) => fs.readFileSync(path.join(__dirname, relativePath), 'utf8');

const onboarding = read('../src/screens/OnboardingScreen.tsx');
const dashboard = read('../src/screens/DashboardScreen.tsx');
const analytics = read('../src/screens/AnalyticsScreen.tsx');
const log = read('../src/screens/LogScreen.tsx');
const settings = read('../src/screens/SettingsScreen.tsx');
const recovery = read('../src/screens/RecoveryScreen.tsx');
const rateSession = read('../src/screens/RateSessionScreen.tsx');
const planSession = read('../src/screens/PlanSessionScreen.tsx');
const timer = read('../src/screens/TimerScreen.tsx');
const repTimeline = read('../src/shared/components/RepTimeline.tsx');
const focusTankInfo = read('../src/shared/components/FocusTankInfoModal.tsx');
const levelProgression = read('../src/shared/components/LevelProgressionSheet.tsx');
const levelUp = read('../src/shared/components/LevelUpSheet.tsx');
const repComplete = read('../src/shared/components/RepCompleteCelebration.tsx');
const achievementDisplay = read('../src/shared/lib/achievementDisplay.ts');
const bottomNav = read('../src/components/index.tsx');
const upgradeSheet = read('../src/shared/components/UpgradePaywallSheet.tsx');
const colors = read('../src/shared/lib/colors.ts');

const PAPER = '#f8f2e6';

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(fullPath);
    return /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

const sourceFileContents = sourceFiles(path.join(__dirname, '../src')).map(file => ({
  file: path.relative(path.join(__dirname, '..'), file),
  source: fs.readFileSync(file, 'utf8'),
}));


function relativeLuminance(hex: string) {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground: string, background: string) {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05)
    / (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
}

function blendOnPaper(hex: string, alpha: number) {
  const channels = [1, 3, 5].map(index => {
    const foreground = parseInt(hex.slice(index, index + 2), 16);
    const background = parseInt(PAPER.slice(index, index + 2), 16);
    return Math.round(foreground * alpha + background * (1 - alpha));
  });
  return `#${channels.map(value => value.toString(16).padStart(2, '0')).join('')}`;
}

test('release-audit small-text colors clear 4.5:1 on paper', () => {
  assert.ok(contrastRatio('#3d6648', PAPER) >= 4.5, 'sage-deep should clear 4.5:1 on paper');
  assert.ok(contrastRatio('#6f6860', PAPER) >= 4.5, 'ink-soft-strong should clear 4.5:1 on paper');
  assert.ok(contrastRatio('#7a5533', PAPER) >= 4.5, 'clay-deep should clear 4.5:1 on paper');
  assert.ok(contrastRatio('#7a5533', blendOnPaper('#a33028', 0.15)) >= 4.5, 'clay-deep should clear 4.5:1 on an ember/15 pill');
  assert.ok(contrastRatio('#3d6648', blendOnPaper('#5c8567', 0.15)) >= 4.5, 'sage-deep should clear 4.5:1 on a sage/15 fill');
  assert.ok(contrastRatio('#9a2c06', blendOnPaper('#c2380a', 0.15)) >= 4.5, 'rust-deep should clear 4.5:1 on a rust/15 fill');
  assert.ok(contrastRatio(blendOnPaper('#3d3530', 0.75), PAPER) >= 4.5, 'timeline time labels should hold at 75% row opacity');
  assert.match(colors, /sageDeep: '#3d6648'/);
  assert.match(colors, /inkSoftStrong: '#6f6860'/);
  assert.match(colors, /clayDeep: '#7a5533'/);
  assert.match(colors, /rustDeep: '#9a2c06'/);
});

test('small sage, clay, and soft-ink text uses the readable variants', () => {
  assert.match(dashboard, /text-xs leading-5 text-sage-deep/);
  assert.match(dashboard, /text-xs font-semibold uppercase tracking-wide text-clay-deep/);

  assert.match(analytics, /text-xs leading-4 text-sage-deep/);
  assert.match(analytics, /COLORS\.inkSoftStrong/);
  assert.match(analytics, /COLORS\.clayDeep/);
  assert.match(analytics, /category\?\.textColor/);
  assert.match(analytics, /SKILL_STAGE_TEXT_COLOR/);

  assert.match(log, /text-sage-deep/);
  assert.match(log, /text-clay-deep/);
  assert.match(onboarding, /text-sage-deep/);
  assert.match(onboarding, /text-clay-deep/);
  assert.match(recovery, /text-sage-deep/);
  assert.match(rateSession, /text-sage-deep/);
  assert.match(rateSession, /text-clay-deep/);
  assert.match(planSession, /text-sage-deep/);
  assert.match(planSession, /text-clay-deep/);
  assert.match(planSession, /text-rust-deep/);
  assert.match(timer, /text-sage-deep/);
  assert.match(timer, /text-clay-deep/);
  assert.match(timer, /COLORS\.inkSoftStrong/);
  assert.match(repTimeline, /text-rust-deep/);
  assert.match(focusTankInfo, /text-sage-deep/);
  assert.match(focusTankInfo, /text-clay-deep/);
  assert.match(levelProgression, /color: '#3d6648'/);
  assert.match(levelUp, /color: '#3d6648'/);
  assert.match(repComplete, /COLORS\.sageDeep/);
  assert.match(achievementDisplay, /textColor/);
  assert.match(achievementDisplay, /CLAY_DEEP = '#7a5533'/);
  assert.match(achievementDisplay, /SAGE_DEEP = '#3d6648'/);

  assert.match(bottomNav, /interpolateColor\(progress\.value, \[0, 1\], \['#6f6860', '#a33028'\]\)/);
});

test('no bare small-text sage, clay, or soft-ink classes remain', () => {
  const bare = sourceFileContents.flatMap(({ file, source }) => {
    const matches: string[] = [];
    for (const line of source.split(/\r?\n/)) {
      if (/text-clay(?![-/\w])/.test(line) || /text-ink-soft(?![-/\w])/.test(line)) {
        matches.push(`${file}: ${line.trim()}`);
      }
    }
    return matches;
  });
  assert.deepStrictEqual(bare, []);

  const bareSage = sourceFileContents.flatMap(({ file, source }) => {
    const matches: string[] = [];
    for (const line of source.split(/\r?\n/)) {
      if (/text-sage(?![-/\w])/.test(line)) matches.push(`${file}: ${line.trim()}`);
    }
    return matches;
  });
  assert.strictEqual(bareSage.length, 2, `unexpected bare text-sage usages: ${bareSage.join(' | ')}`);
  for (const line of bareSage) {
    assert.match(line, /text-xl|body20/, `bare text-sage must be large display text: ${line}`);
  }
});

test('focus tank capacity text uses the readable tone, not the fill tone', () => {
  assert.strictEqual(getFocusTankCapacityFill(80).textColor, '#3d6648');
  assert.strictEqual(getFocusTankCapacityFill(40).textColor, '#7a5533');
  assert.strictEqual(getFocusTankCapacityFill(10).textColor, '#c2380a');
});


test('onboarding omits the unused paywall choice after a purchase', () => {
  assert.match(onboarding, /const storedPaywallChoice = choice === 'free' \? choice : undefined;/);
  assert.match(onboarding, /storedPaywallChoice,\r?\n\s+trainingTimeChoice,/);
  assert.doesNotMatch(onboarding, /escapeRoutes\.length > 0 \? escapeRoutes : undefined,\r?\n\s+choice,/);
});

test('trial confirmation keeps one billing disclosure, inside the review card', () => {
  assert.strictEqual((onboarding.match(/getPlanFinePrint\(/g) ?? []).length, 1);
  assert.match(onboarding, /<AppText className="mt-1\.5 text-xs leading-4 text-ink-mute">\s*\{getPlanFinePrint\(plan\.id/);
});

test('changing the upgrade plan clears the previous purchase or error status', () => {
  assert.match(upgradeSheet, /if \(plan !== selectedPlan\) setBillingStatus\(null\);/);
});

test('settings back button and time adjusters meet the 44pt touch target', () => {
  assert.match(settings, /accessibilityLabel="Back" className="h-11 w-11 items-center justify-center"/);
  const adjusters = settings.match(/className="h-11 w-11 items-center justify-center rounded-lg border border-rule bg-paper-lift"/g) ?? [];
  assert.strictEqual(adjusters.length, 4);
  assert.doesNotMatch(settings, /className="h-10 w-10 items-center justify-center rounded-lg border border-rule bg-paper-lift"/);
});

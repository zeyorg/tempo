const fs = require('fs');
const path = require('path');
const root = __dirname;
function replace(name, old, value) { const file = path.join(root, name); const text = fs.readFileSync(file, 'utf8'); if (!text.includes(old)) throw Error('missing ' + name + ': ' + old); fs.writeFileSync(file, text.replace(old, value)); }
replace('package.json', '"main": "expo/AppEntry"', '"main": "scratch-entry.js"');
fs.writeFileSync(path.join(root, 'scratch-entry.js'), "import registerRootComponent from 'expo/src/launch/registerRootComponent';\nimport App from './App';\nregisterRootComponent(App);\n");
replace('tests/playwright.config.ts', "webServerEnv.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK = 'true';", "webServerEnv.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK = 'false';");
replace('src/supabase/client.ts', 'export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);', 'export const isSupabaseConfigured = true;');
fs.appendFileSync(path.join(root, 'src/supabase/client.ts'), `\n(supabase.auth as any).getUser = async () => ({data:{user:null},error:null});\n(supabase.auth as any).getSession = async () => ({data:{session:null},error:null});\n(supabase.auth as any).onAuthStateChange = () => ({data:{subscription:{unsubscribe:()=>{}}}});\nconsole.log('REMINDER_MOUNT_SENTINEL_4HX8');\n`);
const app = path.join(root, 'src/app/AppRoot.tsx');
const appText = fs.readFileSync(app, 'utf8');
const appModified = appText.replace(/(const reconcileNotifications = \(\) => \{\s*)if \(Platform\.OS === 'web'\) return;/, '$1/* synthetic web mount exercises native notification path */');
if (appText === appModified) throw Error('missing AppRoot notification web guard');
fs.writeFileSync(app, appModified);
replace('src/shared/lib/notifications.ts', "const notifications = await import('expo-notifications');", `const notifications: any = {\n          SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },\n          getPermissionsAsync: async () => ({status:'granted'}),\n          requestPermissionsAsync: async () => ({status:'granted'}),\n          getAllScheduledNotificationsAsync: async () => JSON.parse(localStorage.getItem('fake_notifications') || '[]'),\n          cancelScheduledNotificationAsync: async (id: string) => { const list = JSON.parse(localStorage.getItem('fake_notifications') || '[]'); localStorage.setItem('fake_notifications', JSON.stringify(list.filter((item: any) => item.identifier !== id))); },\n          scheduleNotificationAsync: async (request: any) => { localStorage.setItem('fake_attempts', String(Number(localStorage.getItem('fake_attempts') || 0) + 1)); if (localStorage.getItem('fake_fail') === 'true') throw Error('synthetic scheduling failure'); const list = JSON.parse(localStorage.getItem('fake_notifications') || '[]'); list.push(request); localStorage.setItem('fake_notifications', JSON.stringify(list)); return request.identifier; }\n        };`);
const n = path.join(root, 'src/shared/lib/notifications.ts');
let text = fs.readFileSync(n, 'utf8');
text = text.replaceAll("if (Platform.OS === 'web') return true;", 'if (false) return true;').replaceAll("if (Platform.OS === 'web') return false;", 'if (false) return false;');
fs.writeFileSync(n, text);

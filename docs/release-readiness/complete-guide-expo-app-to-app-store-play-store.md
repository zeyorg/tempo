# Complete Guide: Expo App to App Store (and Play Store)

From finished code to live on the App Store. Assumes you have a working Expo app and access to Claude Code (or a similar AI coding assistant).

Most of the tedious work in this guide can be done by Claude in a single prompt. Where possible, we provide a ready-to-paste prompt that handles multiple steps at once so you are not doing things one by one.

## Phase 1: End-to-End Testing

Before you submit anything, make sure the app actually works.

### 1.1 Run it on a real device

Simulators miss real-world issues. Install Expo Go or build a development client and test on your actual phone.

eas build \--platform ios \--profile development

Install the resulting build on your device via QR code or direct download from the Expo dashboard.

### 1.2 Test every screen and flow

Walk through the app as a new user would:

* Sign up with a fresh account  
* Complete onboarding  
* Use every core feature at least once  
* Test edge cases: empty states, long text, no network, permissions denied  
* Kill the app and reopen it (does state persist?)  
* Log out and log back in  
* Try invalid inputs (blank fields, special characters, extremely long strings)

If you have Claude Code set up with browser tools (Chrome DevTools MCP server), you can ask Claude to do this for you automatically. It will click through the UI, try inputs, and report issues.

### 1.3 Performance check

* Is the app responsive? No jank when scrolling?  
* Do images load quickly?  
* Does the app launch in under 3 seconds?

### 1.4 Fix everything you find

Do not skip this. Apple reviewers will test your app and reject it for crashes, broken flows, or UI bugs.

## Phase 2: Prepare Your App for Production

This phase is about getting your config files and assets ready. Give Claude this prompt and it will handle steps 2.1 through 2.3 in one shot:

**Prompt:** "Review my app.json and eas.json and make sure they are ready for a production App Store and Google Play submission. Check for missing fields, invalid values, and common mistakes. Create eas.json if it doesn't exist. My Apple ID email is \[YOUR EMAIL\]. Also check that my app icon is 1024x1024 with no transparency, and that my splash screen is set up correctly. Fix anything that's wrong."

Here is what Claude is checking and fixing:

### 2.1 app.json

Key things to get right:

* **bundleIdentifier / package**: This is permanent. You cannot change it after your first submission. Use reverse domain notation (com.company.app).  
* **version**: Set to "1.0.0" for your first release.  
* **icon**: Must be 1024x1024px, no transparency, no rounded corners (Apple adds those).  
* **ITSAppUsesNonExemptEncryption**: Set to false unless you use custom encryption. This avoids an extra compliance step on every upload.  
* **infoPlist permission strings**: If your app uses camera, photos, location, etc., you must include human-readable descriptions explaining why. Apple rejects apps with missing or generic permission strings.

### 2.2 eas.json

Set autoIncrement: true under the production build profile so EAS bumps the build number for you automatically.

### 2.3 App icon and splash screen

* **App icon**: 1024x1024px PNG. No transparency. No alpha channel. Apple is strict about this.  
* **Splash screen**: Should match your app's background color and feel instant.  
* **Adaptive icon (Android)**: Foreground image on a colored background.

If you don't have a designer, ask Claude to generate your app icon. Describe your app's purpose and color scheme.

## Phase 3: Build for Production

### 3.1 Install and log in to EAS

npm install \-g eas-cli  
eas login

### 3.2 Build

eas build \--platform ios \--profile production

On your first build, EAS will:

1. Ask you to log into your Apple Developer account  
2. Generate signing certificates and provisioning profiles automatically  
3. Upload your code to Expo's build servers  
4. Build the .ipa file (takes 5-15 minutes)

You will get a URL to download the .ipa when it finishes. You don't need to download it manually; the submit step handles that.

If the build fails, paste the error into Claude. Build errors can be cryptic, but Claude has seen most of them before and can tell you exactly what to fix.

### 3.3 Verify the build

Go to expo.dev, find your build, and confirm it says "Finished" with no errors.

## Phase 4: Apple Developer Account Setup

### 4.1 Enroll in the Apple Developer Program

Go to developer.apple.com and enroll. Costs \$99/year. Approval can take 24-48 hours if Apple needs to verify your identity.

### 4.2 Accept agreements

Log into App Store Connect (appstoreconnect.apple.com). Before you can do anything, you need to accept the latest Apple Developer Agreement. You may also need to fill in tax and banking information if you plan to charge for your app or use in-app purchases.

## Phase 5: Create Your App in App Store Connect

### 5.1 Create a new app

Go to App Store Connect, click "My Apps", then the "+" button, then "New App."

Fill in:

* **Platforms**: iOS  
* **Name**: Your app's display name on the App Store (30 characters max). Must be unique across the entire App Store.  
* **Primary Language**: English (U.S.) or your preferred language  
* **Bundle ID**: Select the one matching your app.json bundleIdentifier. If it doesn't appear, your first EAS build may need to complete first, or register it manually in the Apple Developer portal under Certificates, Identifiers & Profiles.  
* **SKU**: A unique identifier for your app. Can be anything (e.g., "myapp-v1"). Not shown to users.  
* **User Access**: Full Access (default)

### 5.2 Generate your entire App Store listing, privacy policy, and support pages

This is normally the most time-consuming part of the process. Instead of writing everything by hand, give Claude this single prompt and it will generate every text asset you need:

**Prompt:** "I need to submit my app to the App Store. Generate all of the following in one response, ready to copy and paste:

1. **Promotional Text** (170 characters max)  
2. **App Store Description** (4000 characters max, use ALL CAPS section headers like real App Store listings)  
3. **Keywords** (100 characters max, comma-separated, no spaces after commas, singular forms, don't repeat words from the app name)  
4. **Copyright line** (format: '2026 Company Name')  
5. **App Review Notes** (explain how to test the app, mention any special setup, explain features that require API keys or external accounts, tell the reviewer what to do if sign-in is needed)  
6. **Privacy Policy** (full HTML page, compliant with Apple App Store and Google Play requirements)  
7. **Support Page** (HTML page with FAQ and contact info)  
8. **Terms of Service** (HTML page)

About my app:

* Name: \[YOUR APP NAME\]  
* What it does: \[DESCRIBE YOUR APP IN 2-3 SENTENCES\]  
* Key features: \[LIST MAIN FEATURES\]  
* Data collected: \[LIST WHAT USER DATA YOU STORE: email, health data, photos, etc.\]  
* External services used: \[e.g., Supabase for auth, Stripe for payments, Anthropic API for AI\]  
* Company name: \[YOUR COMPANY\]  
* Jurisdiction: \[YOUR COUNTRY\]  
* Contact email: \[YOUR EMAIL\]  
* Does the app require sign-in? \[YES/NO, and if yes, provide test credentials\]  
* Does the app have ads? \[YES/NO\]  
* Does the app have subscriptions or in-app purchases? \[YES/NO\]"

Claude will produce a single response with everything formatted and ready to paste into each App Store Connect field. Host the privacy policy, support page, and terms of service on your website.

### 5.3 Screenshots

Apple requires screenshots at specific pixel dimensions:

* iPhone 6.5" display: 1242x2688px or 1284x2778px (required)  
* iPad 12.9" or 13": 2048x2732px (required if your app supports iPad)  
* Upload 3-10 screenshots per device size  
* Show the most compelling screens first. The first three appear on the App Store search results page.

If you have Claude Code with Chrome DevTools MCP, give it this prompt:

**Prompt:** "Take App Store screenshots of my app. Start the dev server, open the app in Chrome, and capture screenshots of the main screens (auth, home, \[list your key screens\]). Take them at two sizes: iPhone 6.5-inch (viewport 1284x2778 at 1x, or 414x896 at 3x) and iPad 13-inch (viewport 1024x1366 at 2x). Save them to app-store/screenshots/. If any existing screenshots are the wrong dimensions, resize them to match."

Claude will open your app, navigate through each screen, and save correctly sized screenshots.

### 5.4 Set up App Review information

**Sign-In Information**: If your app requires an account, toggle "Sign-in required" ON and provide a demo username and password. Create a real test account for this. If the reviewer can't log in, they will reject your app.

**Contact Information**: Your name, phone number, and email.

**Notes**: The review notes generated in step 5.2 go here.

### 5.5 Choose your release strategy

At the bottom of the version page:

* **Manually release**: You approve when it goes live after Apple approves it. Good for coordinating launches.  
* **Automatically release**: Goes live as soon as Apple approves. Simplest option.  
* **Automatically release after a date**: Schedule a specific launch date.

## Phase 6: App Privacy and Compliance

### 6.1 App Privacy (required)

In the left sidebar, go to "App Privacy." Apple requires you to declare what data your app collects. For each data type (name, email, health data, etc.), you must specify:

* Whether you collect it  
* Whether it is linked to the user's identity  
* Whether it is used for tracking

If you are not sure what data your app collects, give Claude this prompt:

**Prompt:** "Scan my codebase and list every piece of user data this app collects, stores, or sends to external services. For each item, tell me: what it is, where it's stored, whether it's linked to the user's identity, and whether it's used for tracking. Format this as a table I can use to fill in Apple's App Privacy declarations and Google's Data Safety form."

### 6.2 Age Rating

Go to "App Information" in the sidebar and complete the age rating questionnaire. For a basic app with no objectionable content, you will likely get a 4+ rating.

### 6.3 Content Rights

Apple will ask if your app contains third-party content. If everything is original, select "No."

## Phase 7: Submit the Build

### 7.1 Upload via EAS

eas submit \--platform ios \--latest

On first run, EAS will prompt you to connect to App Store Connect. It will:

1. Generate or reuse an App Store Connect API key  
2. Upload your .ipa to App Store Connect  
3. The build appears in TestFlight first for processing (takes 15-30 minutes)

### 7.2 Wait for processing

After upload, Apple processes the build. You will get an email when it is ready. This usually takes 15-30 minutes but can take up to an hour.

### 7.3 Attach the build to your version

In App Store Connect, go to your app version page. Under "Build," click the "+" button and select the processed build. If you don't see it, wait for the processing email.

### 7.4 Submit for review

Once everything is filled in and the build is attached:

1. Click "Add for Review" (top right of the version page)  
2. Review the submission summary  
3. Click "Submit to App Review"

Your app status changes to "Waiting for Review."

## Phase 8: The Review Process

### 8.1 Timeline

* Most apps are reviewed within 24-48 hours  
* First submissions sometimes take longer  
* You can check status in App Store Connect or the App Store Connect app on your phone

### 8.2 Common rejection reasons

**Crashes or bugs**: The reviewer found a crash. Test more thoroughly next time.

**Incomplete metadata**: Missing screenshots, broken URLs, or incomplete descriptions.

**Guideline 2.1 (Performance)**: App doesn't work as described, has placeholder content, or is too simple.

**Guideline 2.3 (Accurate Metadata)**: Screenshots don't match the actual app, or the description promises features that don't exist.

**Guideline 4.0 (Design)**: UI is too confusing, doesn't follow basic usability standards, or looks broken on certain devices.

**Guideline 5.1.1 (Data Collection and Storage)**: Privacy policy is missing or doesn't match your privacy declarations.

**Sign-in issues**: Reviewer couldn't log in with the credentials you provided, or you forgot to provide them.

### 8.3 If you get rejected

Don't panic. Read the rejection message carefully. Apple tells you exactly which guideline you violated and usually includes specific feedback. Fix the issue, rebuild if necessary, and resubmit. Rejections are normal, especially on first submissions.

Paste the rejection message into Claude and ask "why was my app rejected and how do I fix it?" Claude will interpret Apple's guidelines, explain what they actually want, and help you make the changes needed to pass review.

You can also reply to the reviewer through the Resolution Center in App Store Connect if you think the rejection was a mistake or need clarification.

## Phase 9: Post-Launch

### 9.1 Monitor

* Check App Store Connect analytics for downloads and impressions  
* Monitor crash reports in Xcode Organizer or App Store Connect  
* Read user reviews and respond to them

### 9.2 Updates

To release an update:

1. Make your code changes  
2. Bump the version in app.json if it is a meaningful update (1.0.0 to 1.1.0)  
3. Build: eas build \--platform ios \--profile production (build number auto-increments)  
4. Submit: eas submit \--platform ios \--latest  
5. In App Store Connect, create a new version, attach the build, and submit for review

Updates go through the same review process but are usually approved faster.

## Addendum: Google Play Store

The process is similar but has some key differences. If you already generated your App Store listing with the prompt in Phase 5, give Claude this follow-up:

**Prompt:** "I already have my App Store listing. Now generate my Google Play Store listing based on the same app. I need: app title (30 chars max), short description (80 chars max), full description (4000 chars max, use shorter paragraphs and bullet points instead of ALL CAPS headers), and release notes for version 1.0. Also generate a Data Safety declaration mapping from the Apple App Privacy data I already declared: \[paste your Apple privacy data or tell Claude to look at the file it already generated\]."

### A.1 Google Play Developer Account

Go to play.google.com/console and register. Costs \$25 one-time (no annual fee). Approval can take a few days, especially for new accounts. Google has been increasingly strict about developer verification, so have your ID ready.

### A.2 Build for Android

eas build \--platform android \--profile production

This produces an .aab (Android App Bundle) file. EAS generates a signing keystore automatically on the first build. **Back up this keystore immediately.** If you lose it, you can never update your app.

eas credentials

Use this command to download and save your keystore file somewhere safe.

### A.3 Create your app in Play Console

Go to Google Play Console and click "Create App." Fill in:

* App name  
* Default language  
* App or Game  
* Free or Paid (cannot be changed later)  
* Developer Program Policies (accept)

### A.4 Complete the setup checklist

Google has a setup dashboard with everything you need to complete before you can publish:

**Store listing**: Title, short description, full description, screenshots (at least 2 phone screenshots, 4-8 recommended), feature graphic (1024x500px, required), app icon (512x512px). Use the text Claude generated from the prompt above.

**Content rating**: Complete the IARC questionnaire. It asks about violence, language, sexuality, etc. Takes about 5 minutes.

**Target audience**: Select age groups. If your app is not specifically for children, select 18+ to avoid extra children's privacy requirements (COPPA).

**Data safety**: Use the data safety declaration Claude generated from the prompt above.

**App category**: Select your category and provide contact details (email and optionally website/phone).

### A.5 Create a Google Play Service Account Key

This is needed for EAS to upload builds automatically. It is the most confusing part of the Android process. Ask Claude to walk you through it step by step:

**Prompt:** "Walk me through creating a Google Play Service Account Key so EAS can upload builds to Google Play automatically. I need step-by-step instructions for: setting up API access in Play Console, creating a service account in Google Cloud Console, generating a JSON key, and granting the right permissions. Tell me exactly what to click at each step."

### A.6 Submit via EAS

eas submit \--platform android \--latest

EAS will ask for the path to your service account JSON key on first run. After that, it remembers.

### A.7 Create a release

After EAS uploads the .aab:

1. Go to Play Console, then your app, then Production  
2. Click "Create new release"  
3. Your uploaded .aab should appear automatically  
4. Add release notes (what's new in this version)  
5. Click "Review release"  
6. Click "Start rollout to Production"

### A.8 Review timeline

Google's review process is typically faster than Apple's:

* First submission: 1-3 days (can take up to 7 days for brand new developer accounts)  
* Updates: Usually a few hours to 1 day

### A.9 Key differences from iOS

* **No TestFlight equivalent built in.** Google has internal testing, closed testing, and open testing tracks. You can use these to beta test before going to production.  
* **Staged rollouts.** Google lets you release to a percentage of users (e.g., 20%) and gradually increase. Apple does not have this.  
* **App signing.** Google manages app signing keys through Play App Signing. Your upload key (the one EAS uses) is different from the signing key Google uses to sign the final APK. This means if you lose your upload key, Google can help you reset it. Apple cannot do this.  
* **No strict device screenshot requirements.** Google is more flexible about screenshot dimensions. Phone screenshots should be between 320px and 3840px on each side, with a 16:9 aspect ratio preferred.  
* **Content policies.** Google has different content policies than Apple. Some things Apple allows, Google does not, and vice versa. Read Google's Developer Program Policies if your app is in a sensitive category.  
* **Updates are faster.** Both building and reviewing updates is generally faster on Google Play.


# AGENT.md — Arbeitszeit-Rechner

Essential setup, architecture, and product requirements for AI agents working in this repository. Read in full before making changes.

---

## 1. Project Overview

**Arbeitszeit Rechner** (`arbeitszeit-rechner`) is a bilingual (German/English) **work-hour tracking mobile app** for iOS and Android built with **React Native + Expo Router**. It targets shift workers — nurses, physiotherapists, cleaners, caregivers, and freelancers — with **100% local on-device persistence** via `AsyncStorage` (no backend in v1.x).

- **Repository:** `https://github.com/munichsoft/arbeitszeit-rechner`
- **App Name:** `Arbeitszeit Rechner`
- **Bundle ID / Android Package:** `com.arbeitszeitrechner.app`
- **URL Scheme:** `arbeitszeit-rechner`
- **EAS Project ID:** `bb0fa890-268a-4909-a164-b42e6ab9d6e0`
- **Core Stack:** TypeScript (`~5.9.2`, `strict: true`) · React `19.1` · React Native `0.81.5` · Expo SDK `54` (`~54.0.35`) · Expo Router `v6` (`~6.0.24`) · Zustand `v5` · AsyncStorage · `date-fns` `v4` · `react-native-svg` · `@expo-google-fonts/outfit` · `expo-print` · `expo-sharing` · `expo-file-system` · `expo-document-picker` · `expo-notifications` · `expo-haptics` · `expo-store-review` · `expo-localization` · `expo-application` · `expo-device` · `posthog-react-native` · `@react-native-community/datetimepicker`
- **Native Runtime Flags:** `newArchEnabled: false`, Hermes JS engine enabled (`ios/Podfile.properties.json`, `android/gradle.properties`), `edgeToEdgeEnabled: true` (Android), iOS minimum deployment target `15.1`, tablet support disabled (`supportsTablet: false`), portrait orientation locked.

---

## 2. Environment & Local Setup

> **Development Build Required:** Custom native modules (`@react-native-community/datetimepicker`, `expo-notifications`, `expo-print`, `expo-sharing`, `expo-document-picker`, `expo-file-system`, `expo-store-review`, `expo-localization`, `expo-application`, `expo-device`) mean **standard Expo Go is unsupported**. Run a local Development Build or EAS build.

### Prerequisites & Tooling Versions

| Requirement | Version / Config | Source / Notes |
|---|---|---|
| **Node.js** | `>= 18` (verified on `v23.10.0`) | Used by Metro, Expo CLI, and Xcode build phases (`ios/.xcode.env`) |
| **npm** | Configured via `.npmrc` | Uses `registry=https://registry.npmjs.org/` and `legacy-peer-deps=true` |
| **Ruby** | `3.2.10` | Pinned in `.ruby-version` for CocoaPods / iOS native builds |
| **Xcode & CocoaPods** | macOS + iOS `>= 15.1` | Required for `npx expo run:ios` and local iOS EAS builds |
| **Java (JDK)** | **Java 17** (e.g. Homebrew `openjdk@17`) | Required by Gradle / Android builds (`npx expo run:android`) |
| **Android SDK** | Android Studio / emulator | Required for `npx expo run:android` |
| **EAS CLI** | `>= 16.0.0` (`npm install -g eas-cli`) | Configured in `eas.json` (`appVersionSource: "local"`) |

### Native Folders (`/ios`, `/android`)

- `/ios` and `/android` are listed in `.gitignore` as generated native prebuild directories (though prebuilt artifacts exist locally for native development).
- Expo config plugins in `app.json`: `expo-router`, `expo-font`, `expo-notifications`, `expo-localization`.
- If native plugins or `app.json` native fields change, regenerate/sync native projects (`npx expo prebuild`) or rebuild native binaries before testing.

### Setup & Run Commands

```bash
# 1. Install JS dependencies (.npmrc applies registry + legacy-peer-deps=true)
npm install

# 2. Type-check TypeScript (strict mode) & run unit tests
npx tsc --noEmit
npm test

# 3. Start Metro bundler (clear cache after dependency/config changes)
npx expo start --clear

# 4. Build & run native dev apps
npx expo run:ios
npx expo run:android   # Ensure JAVA_HOME points to JDK 17
```

### Building & Releasing (EAS)

Profiles defined in `eas.json`:

| Profile | Platform | Output / Settings |
|---|---|---|
| `development` | iOS & Android | `developmentClient: true`, `distribution: "internal"` |
| `preview` | Android | `.apk` (`distribution: "internal"`) |
| `preview` | iOS | Ad-hoc `.ipa` (`distribution: "internal"`, `simulator: false`) |
| `preview_device` | iOS | Simulator build extending `preview` (`simulator: true`) |
| `production` | Android | Signed `.aab` (`buildType: "app-bundle"`) |
| `production` | iOS | Signed `.ipa` (`autoIncrement: true`) |

```bash
eas build -p android --profile preview
eas build -p ios --profile preview
eas build -p android --profile production
eas build -p ios --profile production
```

Before every production release, update `version`, `android.versionCode`, and `ios.buildNumber` in `app.json` (and align `android/app/build.gradle` if building locally).

---

## 3. Repository Layout

```text
arbeitszeit-rechner/
├── app/
│   ├── _layout.tsx                  # Root stack: Outfit fonts, SplashScreen, Notifications handler,
│   │                                # orphaned-timer cleanup, ghost_entry_migration_v2, reminder & analytics init
│   └── (tabs)/
│       ├── _layout.tsx              # 4-tab Expo Router layout with custom BottomTabBar
│       ├── index.tsx                # Übersicht (Dashboard) — ArbZG banner, optional timer, 7-day strip,
│       │                            # stat cards, cycleable Überstunden tile, recent 3 entries, FAB
│       ├── aktivitat.tsx            # Schichten (Activity) — month navigator + MonthCalendarView + FAB
│       ├── berichte.tsx             # Berichte (Reports) — Übersicht analytics & Bericht erstellen export
│       │                            # (auto-inclusive filters, report renaming, inline earnings toggle)
│       └── einstellungen.tsx        # Einstellungen (Settings) — profile, i18n, theme, pay/schedule,
│                                    # Jobs CRUD, CSV export, JSON backup/restore, share/analytics opt-out, reminders, ArbZG info
│
├── components/
│   ├── AddProjectModal.tsx          # Create/edit/delete job with type chips, optional weeklyTargetHours,
│   │                                # workingDays, startDate, 6 color swatches, billable toggle, onCreated
│   ├── BottomTabBar.tsx             # Safe-area-aware 4-tab bar
│   ├── EmptyState.tsx               # Empty state icon, title, hint, optional CTA
│   ├── EntryEditModal.tsx           # Create/edit/delete entry; copy-from-previous banner; EntryType picker;
│   │                                # inline job creation ('Neuen Auftrag anlegen'); native pickers; notes
│   ├── FAB.tsx                      # Safe-area-aware floating action button positioned above tab bar
│   ├── MonthCalendarView.tsx        # Monthly day-by-day table with work & non-work type badges, expand/collapse
│   ├── ProjectCard.tsx              # Job card showing client, name, total hours, billable badge, edit trigger
│   ├── StatCard.tsx                 # Reusable metric card with optional SVG sparkline
│   ├── TimeEntryCard.tsx            # Shift/entry card with live timer state, type/client chip, earnings
│   ├── TimerDisplay.tsx             # Live HH:MM:SS timer with Pause/Resume, Stop, haptic feedback, job picker
│   └── WeeklyProgress.tsx           # Weekly goal progress bar + Mo–Fr labels
│
├── constants/
│   ├── colors.ts                    # LightColors & DarkColors (Emerald/Teal palette) + ColorPalette type
│   ├── spacing.ts                   # Spacing (4px base grid), Radius, Shadow tokens
│   └── typography.ts                # Outfit type scale styles
│
├── hooks/
│   ├── useThemeColors.ts            # Resolves LightColors / DarkColors from settings + OS color scheme
│   └── useTranslation.ts            # Returns German ('de') or English ('en') translation strings
│
├── store/
│   ├── useTimeStore.ts              # Zustand + AsyncStorage ('time-store-v2'): entries, projects, timer,
│   │                                # overtime & neutral-day bonus calculations, sample data injector
│   └── useSettingsStore.ts          # Zustand + AsyncStorage ('settings-store-v3'): profile, i18n, theme,
│                                    # pay, workingDays, jobStartDate, enableTimer, reminder, analytics/review state
│
├── utils/
│   ├── analytics.ts                 # Lazy PostHog EU runtime client (`eu.i.posthog.com`), crash & log capture, no-op when key unset
│   ├── analyticsCore.ts             # Pure PII-stripping property/log allowlists (`sanitizeAnalyticsProps`, `sanitizeLogAttributes`, `filterBeforeSendEvent`) & tracker
│   ├── analyticsCore.test.ts        # Node unit tests for analytics/log allowlisting, `before_send` filtering, and fail-safe tracking
│   ├── backupHelpers.ts             # Full JSON backup export & validated restore (expo-document-picker)
│   ├── exportHelpers.ts             # File-system rename/export wrappers (expo-file-system/legacy, expo-print, expo-sharing)
│   ├── formatTime.ts                # HH:MM:SS, duration formatting, German dates, earnings, weekday helpers
│   ├── germanLaborLaw.ts            # ArbZG §3, §4, §5 advisory checks
│   ├── growthHelpers.ts             # Pure review-prompt eligibility gating & bilingual share payload builder
│   ├── growthHelpers.test.ts        # Node unit tests for review eligibility cooldown/caps and sharing
│   ├── i18n.ts                      # Complete 'de' and 'en' translation dictionaries
│   ├── notificationHelpers.ts       # Daily shift reminder permissions & scheduling ('daily-reminder')
│   ├── reportFormatters.ts          # Pure CSV & PDF HTML formatters (notes, entry types, custom title)
│   ├── reportFormatters.test.ts     # Node unit tests for CSV/PDF formatting seams
│   ├── reportHelpers.ts             # Pure report entry filtering & filename sanitization helpers
│   ├── reportHelpers.test.ts        # Node unit tests for report filtering & filename sanitization
│   └── storeReview.ts               # Milestone-gated native review trigger (`expo-store-review`)
│
├── assets/                          # App icons, adaptive icon, splash icon, favicon
├── android/ & ios/                  # Native projects (gitignored; generated/managed via Expo prebuild)
├── .env.example                     # Optional PostHog EU key template (`EXPO_PUBLIC_POSTHOG_API_KEY`)
├── app.json                         # Expo app configuration & plugins
├── eas.json                         # EAS build & submit profiles
├── package.json                     # Dependencies & npm scripts (`start`, `android`, `ios`, `web`, `test`)
├── posthog.json                     # PostHog CLI metadata (`eu.posthog.com`, project `411321`)
├── tsconfig.json                    # Extends expo/tsconfig.base with `strict: true`
├── .npmrc                           # Public npm registry + legacy-peer-deps=true
├── .ruby-version                    # Ruby 3.2.10
├── index.ts                         # Expo Router entry (`package.json` main; imports `expo-router/entry`)
├── App.tsx                          # Unused default Expo starter screen (kept from template)
├── next-features.md                 # Planned v1.1 & v2.0 (Supabase + Next.js employer dashboard) roadmap
├── store_publishing_assets.md       # App Store & Play Store metadata, Data Safety, and privacy copy
├── privacy-policy.html              # Static HTML bilingual privacy policy
└── AGENT.md                         # This file
```

---

## 4. State Management & Data Contracts

Both Zustand stores persist locally to `AsyncStorage`. **Never rename persisted keys or make breaking schema changes without writing an explicit migration.**

### `useTimeStore` (`AsyncStorage` key: `'time-store-v2'`)

```typescript
export type EntryType = 'work' | 'vacation' | 'sick' | 'holiday' | 'school';

export interface TimeEntry {
  id: string;
  projectId: string;
  startTime: string;         // ISO 8601
  endTime: string | null;    // null = currently running active timer
  pauseMinutes: number;
  notes: string;
  billable: boolean;
  type?: EntryType;          // undefined treated as 'work' for backwards compatibility
}

export interface Project {
  id: string;
  name: string;
  client: string;
  hourlyRate: number;        // EUR / configured currency
  billable: boolean;
  color: string;             // hex
  weeklyTargetHours?: number;
  workingDays?: number[];    // ISO weekdays: 1=Mon ... 7=Sun
  startDate?: string;        // ISO date string
}
```

Additional store state & invariants:
- `activeEntryId: string | null` and `activePauseStart: string | null`.
- **Single active shift:** At most one entry may be active (`endTime === null`). `startTimer()` calls `stopTimer()` first if `activeEntryId` is already set.
- **Ghost entry protection (< 60s):** `stopTimer()` discards entries whose net worked duration (`elapsed - pause`) is `< 60` seconds. `app/_layout.tsx` also runs a one-time AsyncStorage migration (`ghost_entry_migration_v2`) on startup to remove stuck `endTime === null` entries (where `id !== activeEntryId`) and completed entries with `< 60s` net duration.
- **Non-work entries (`vacation | sick | holiday | school`):** Saved as `00:00`–`23:59:59`, `pauseMinutes: 0`, `billable: false`. `getDurationHours()` returns `0` for non-work entries, while `getNeutralDayBonus()` credits expected daily target hours per unique non-work day so overtime is not penalized.
- **Overtime calculation:** `getWeeklyOvertime()` and `getCumulativeOvertime()` check whether any project defines custom schedule fields (`weeklyTargetHours`, `workingDays`, `startDate`). If present, targets sum per project; otherwise they fall back to global `weeklyTargetHours`, `workingDays`, and `jobStartDate`.

### `useSettingsStore` (`AsyncStorage` key: `'settings-store-v3'`)

```typescript
{
  language: 'de' | 'en';           // default: 'de'
  theme: 'light' | 'dark' | 'system'; // default: 'system'
  userName: string;
  userEmail: string;
  hourlyRate: number;              // default: 0
  currencySymbol: '€' | '$' | '£' | 'CHF'; // default: '€'
  weeklyTargetHours: number;       // default: 40
  timeFormat: 'HH:MM' | 'decimal'; // default: 'HH:MM'
  pushNotifications: boolean;      // default: true
  weeklyEmailSummary: boolean;     // default: false
  showEarnings: boolean;           // default: false
  enableTimer: boolean;            // default: false (disabling cancels active timer)
  jobStartDate: string | null;     // default: null (floor for cumulative overtime)
  workingDays: number[];           // default: [1, 2, 3, 4, 5] (1=Mon..7=Sun)
  reminderEnabled: boolean;        // default: false
  reminderTime: string;            // default: '20:00' ("HH:MM")
  analyticsEnabled: boolean;       // default: true (anonymous EU analytics opt-out toggle)
  reportExportCount: number;       // default: 0 (tracks completed exports for review gating)
  reviewPromptCount: number;       // default: 0 (lifetime native review prompt counter)
  lastReviewPromptAt: string | null; // default: null (ISO timestamp for 60-day review cooldown)
}
```

- Disabling `enableTimer` via `setEnableTimer(false)` (and startup cleanup in `app/_layout.tsx`) immediately cancels any active timer via `useTimeStore.getState().cancelTimer()`.

---

## 5. Design System & UI Rules

### Theme Tokens (`constants/colors.ts`)

| Token | Light (`LightColors`) | Dark (`DarkColors`) |
|---|---|---|
| `background` | `#FFFFFF` | `#111827` |
| `surface` | `#FFFFFF` | `#1F2937` |
| `primary` / `actionBlue` | `#10B981` | `#34D399` |
| `secondary` | `#0F766E` | `#2DD4BF` |
| `outline` | `#9CA3AF` | `#6B7280` |
| `cardBorder` / `outlineVariant` | `#E5E7EB` | `#374151` |
| `error` | `#EF4444` | `#F87171` |
| `warningAmber` | `#F59E0B` | `#FBBF24` |

*(Note: `actionBlue` / `activeBlue` key names are retained for backwards compatibility, but now map to Emerald green tokens.)*

### Typography & Layout (`constants/typography.ts`, `constants/spacing.ts`)

- **Font Family:** `Outfit` (`Outfit_400Regular`, `Outfit_500Medium`, `Outfit_600SemiBold`, `Outfit_700Bold`) loaded in `app/_layout.tsx` via `@expo-google-fonts/outfit`.
- **Spacing Grid:** `4px` base (`base: 4`, `xs: 8`, `sm: 12`, `md: 16`, `lg: 24`, `xl: 32`, `containerPadding: 16`, `gutter: 12`).
- **Radii:** `sm: 2`, `md: 4`, `lg: 8` (inputs/buttons), `xl: 12` (cards/modals), `xxl: 16`, `full: 9999` (chips/pills).
- **Shadows:** `Shadow.level1`, `Shadow.level2`, `Shadow.actionBlueGlow` (emerald glow `#10B981`).

### UI Rules & Known Legacy Quirks

1. **Always use `useThemeColors()`** for dynamic light/dark/system colors — never introduce static `Colors` imports or hardcoded hex colors in new components.
2. **Known legacy edge cases (do not replicate):**
   - `app/(tabs)/index.tsx` and `app/(tabs)/einstellungen.tsx` still contain legacy `C.background === '#0F1117'` dark checks even though `DarkColors.background` is `'#111827'`. Use `theme`/`useColorScheme()` or compare against `DarkColors.background` when writing new mode-specific logic.
   - `components/StatCard.tsx`, some inline profile styles/icons in `app/(tabs)/einstellungen.tsx`, and fallback stylesheet definitions in `app/(tabs)/berichte.tsx` still reference static `Colors`.
3. **Safe area insets required:** Wrap screens in `SafeAreaView` (`react-native-safe-area-context`); `FAB` and `BottomTabBar` account for `insets.bottom` so scrollable content needs bottom clearance (`height: 100`).
4. **Native date/time pickers required:** Use `@react-native-community/datetimepicker` (`spinner` + confirm header on iOS, `default` dialog on Android). Do not swap for custom JS pickers.

---

## 6. Product & Compliance Requirements

### 1. Offline-First Persistence (v1.x)
- All user work/profile data lives locally in `AsyncStorage` (`time-store-v2`, `settings-store-v3`). Do not introduce personal/shift data sync or custom backend calls without following the v2.0 Supabase architecture plan in [`next-features.md`](./next-features.md).

### 2. Bilingual Localization (`de` | `en`)
- Most UI copy lives in `utils/i18n.ts` and is read via `hooks/useTranslation.ts`. Add every new UI key to **both** `de` and `en` (`TranslationKeys = typeof de`), keeping them type-aligned.
- Screen/report date formatting uses `date-fns` (`de` / `enUS` locales driven by `useSettingsStore().language`), though some helper utilities (`utils/formatTime.ts` `formatGermanDate`/`formatSectionHeader`/`WEEKDAY_LABELS`, `utils/germanLaborLaw.ts`, and `berichte.tsx` 12-month `dateFnsFormat` labels) remain German/default-locale.

### 3. German Labor Law (ArbZG — Advisory Only)
Implemented in `utils/germanLaborLaw.ts` (`runAllChecks`):

| Section | Rule | Behavior |
|---|---|---|
| **§3** | Max 10 hours/day | Warns when `totalHoursToday > 10` |
| **§4** | 30 min break after `> 6h`; 45 min after `> 9h` | Warns when `pauseMinutes` is below threshold |
| **§5** | Min 11 hours rest between consecutive shifts | Warns when `0 < restHours < 11` |

- Warnings appear in a yellow banner on the Dashboard (`index.tsx`). **Never block saving or auto-mutate user shift data.**
- *(Note: `index.tsx` currently passes a fixed `30` min pause to `runAllChecks(todayHours, todayHours, 30, todayEntries)`.)*

### 4. Reports, Work Documentation & Export (`utils/reportHelpers.ts`, `utils/reportFormatters.ts`, `utils/exportHelpers.ts`, `app/(tabs)/berichte.tsx`)
- **Zero-Settings Job Creation:** `EntryEditModal.tsx` supports inline job creation (`AddProjectModal`) directly from the `Auftrag / Arbeitgeber` field and auto-selects newly created jobs without leaving for Settings.
- **Auto-Inclusive Report Filtering:** `berichte.tsx` uses exclusion-based filtering (`filterReportEntries`) with `startOfDay`/`endOfDay` calendar bounds so unassigned shifts and newly added jobs appear automatically in reports.
- **CSV & PDF Export:** Comma-delimited (`,`) CSV (`expo-file-system/legacy`) and HTML->PDF (`expo-print`) both include documented work (`Notizen`), entry types (`vacation`/`sick`/`holiday`/`school` rendered at `0h` net worked time), and optional earnings (controlled by Settings' `showEarnings` or per-report inline toggle in `berichte.tsx`).
- **Pre-Send Report Renaming:** Users can edit the report name directly in `berichte.tsx` (`Berichtsname`) before generating/sharing; `sanitizeReportFileName()` sanitizes the name for both `.csv` and `.pdf` (via `FileSystem.moveAsync`), and PDF uses the custom title in `<h1>`.
- **Excel UI note:** `berichte.tsx` displays an `'excel'` option in the format selector, while `handleExport()` currently treats non-`'csv'` formats as PDF (true `.xlsx` export is planned for v1.1 in `next-features.md`).

### 5. Backup & Restore (`utils/backupHelpers.ts`)
- **Export:** Serializes `{ version: 1, app: 'arbeitszeit-rechner', timestamp, timeStore, settingsStore }` to `Backup_Arbeitszeit_YYYY-MM-DD.json` via `expo-file-system/legacy` and `expo-sharing`.
- **Import:** Picks a `.json` file via `expo-document-picker`, validates `backup.app === 'arbeitszeit-rechner'` and store shapes, prompts destructive confirmation in `einstellungen.tsx`, and restores both Zustand stores via `.setState(...)`.

### 6. Daily Reminder Notifications (`utils/notificationHelpers.ts`)
- Uses `expo-notifications` (`Notifications.setNotificationHandler` in `app/_layout.tsx`).
- `scheduleDailyReminder()` cancels any pending `'daily-reminder'` notification and schedules a one-shot `DATE` trigger at `reminderTime` (today if no entries exist yet today and the target time hasn't passed, otherwise tomorrow).
- Automatically re-evaluates on app startup and whenever `useTimeStore` entry count changes (`app/_layout.tsx`), and skips scheduling on `Platform.OS === 'web'`.

### 7. Anonymous Product Analytics & Growth Levers (`utils/analyticsCore.ts`, `utils/analytics.ts`, `utils/growthHelpers.ts`, `utils/storeReview.ts`)
- **PostHog EU Cloud:** Configured lazily via `EXPO_PUBLIC_POSTHOG_API_KEY` (and optional `EXPO_PUBLIC_POSTHOG_HOST`, defaulting to `https://eu.i.posthog.com`, plus `posthog.json` metadata for project `411321`) with `personProfiles: 'never'`, `disableGeoip: true`, `enableSessionReplay: false`, `disableSurveys: true`, `disableRemoteFeatureFlags: true`, `captureAppLifecycleEvents: false`, `setDefaultPersonProperties: false`, uncaught JS/Promise `errorTracking` (`exceptionSteps: { enabled: false }`), and SDK `logs` (`logAppEvent`). Safely no-ops (with a quiet `__DEV__` warning) when the env key is unset; keep `.env` secrets out of git (use `.env.example` as template).
- **Strict Zero-PII Allowlist & Outbound Gate:** All telemetry passes through `sanitizeAnalyticsProps()`, log attributes pass through `sanitizeLogAttributes()`, and all PostHog events/exceptions pass through `before_send` (`filterBeforeSendEvent()`) in `utils/analyticsCore.ts`. Never send `notes`, `userName`, `userEmail`, `hourlyRate`, `client`/job names, timestamps, backup file contents, or earnings. Always honor Settings' `analyticsEnabled` opt-out switch (`syncAnalyticsOptIn`).
- **Growth Levers & Privacy Policy Sync:** Keep `shouldPromptForReview()` milestone gating (`>= 2` completed exports or `>= 5` completed shifts, 60-day cooldown, max 3 prompts) and Settings' 1-tap `Share App` CTA intact. Update `privacy-policy.html` and `store_publishing_assets.md` Data Safety answers whenever collected telemetry properties change.

---

## 7. Engineering, TypeScript & Git Standards

- **Branching:** Always develop on `develop` (or feature branches off `develop`). **Never commit or push directly to `master`.**
- **Commits:** Use conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, etc.).
- **TypeScript Strictness & Testing:** `tsconfig.json` enforces `"strict": true`. Run `npx tsc --noEmit` and `npm test` before committing.
  - Declare explicit return types on exported functions, store selectors/actions, and helper utilities.
  - Guard nullable/indexed lookups (avoid unguarded array indexing or non-null assertions in new code).
  - Avoid `as any` and unsafe type assertions (`as unknown as T`); prefer discriminated unions and runtime validation.
- **Verification & Review:** Before committing and pushing, perform a two-axis code review (**Standards Axis**: repo conventions + TypeScript strictness + code smell check; **Spec Axis**: requirement completeness with no scope creep) and verify `npx tsc --noEmit` and `npm test` pass cleanly.

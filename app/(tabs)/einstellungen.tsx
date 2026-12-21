import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, TextInput, Alert, Platform, KeyboardAvoidingView, Share,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as StoreReview from 'expo-store-review';
import { Colors } from '../../constants/colors';
import { Spacing, Radius, Shadow } from '../../constants/spacing';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTimeStore } from '../../store/useTimeStore';
import { useTranslation } from '../../hooks/useTranslation';
import { useThemeColors } from '../../hooks/useThemeColors';
import { exportCSV } from '../../utils/exportHelpers';
import { exportBackup, importBackup } from '../../utils/backupHelpers';
import { scheduleDailyReminder, requestNotificationPermissions } from '../../utils/notificationHelpers';
import { logAppEvent, syncAnalyticsOptIn, trackEvent } from '../../utils/analytics';
import { buildShareAppPayload, PLAY_STORE_URL } from '../../utils/growthHelpers';
import ProjectCard from '../../components/ProjectCard';
import AddProjectModal from '../../components/AddProjectModal';
import type { Language } from '../../utils/i18n';
import type { Theme } from '../../store/useSettingsStore';
import type { Project } from '../../store/useTimeStore';

// ── Reusable settings row ──────────────────────────────────────────────────────
// ── SettingsRow with dynamic colors ──────────────────────────────────────────
function SettingsRow({
  icon, label, sublabel, value, toggle, toggleValue, onToggle, onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sublabel?: string;
  value?: string;
  toggle?: boolean;
  toggleValue?: boolean;
  onToggle?: (v: boolean) => void;
  onPress?: () => void;
}) {
  const C = useThemeColors();
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={onPress ? 0.7 : 1} disabled={!onPress && !toggle}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={C.onSurfaceVariant} />
      </View>
      <View style={styles.rowContent}>
        <Text style={[styles.rowLabel, { color: C.onSurface }]}>{label}</Text>
        {sublabel && <Text style={[styles.rowSublabel, { color: C.onSurfaceVariant }]}>{sublabel}</Text>}
      </View>
      {toggle && (
        <Switch value={toggleValue} onValueChange={onToggle}
          trackColor={{ false: C.surfaceContainerHighest, true: C.actionBlue }}
          thumbColor={C.surface} />
      )}
      {value && <Text style={[styles.rowValue, { color: C.onSurfaceVariant }]}>{value}</Text>}
      {!toggle && !value && onPress && <Ionicons name="chevron-forward" size={18} color={C.outline} />}
    </TouchableOpacity>
  );
}

// ── Section wrapper with dark-aware background ────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const C = useThemeColors();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: C.onSurfaceVariant }]}>{title}</Text>
      <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.cardBorder }]}>{children}</View>
    </View>
  );
}

// ── Screen ─────────────────────────────────────────────────────────────────────
export default function EinstellungenScreen() {
  const t = useTranslation();
  const C = useThemeColors();
  const {
    language, setLanguage,
    theme, setTheme,
    userName, userEmail, hourlyRate, currencySymbol, weeklyTargetHours,
    timeFormat, pushNotifications, showEarnings, enableTimer, jobStartDate, workingDays,
    reminderEnabled, reminderTime, analyticsEnabled,
    setUserName, setUserEmail,
    setHourlyRate, setCurrencySymbol, setWeeklyTargetHours, setTimeFormat, setPushNotifications, setShowEarnings, setEnableTimer, setJobStartDate, setWorkingDays,
    setReminderEnabled, setReminderTime, setAnalyticsEnabled,
  } = useSettingsStore();

  const { entries, projects, getTotalHoursForProject } = useTimeStore();

  // Project / job management
  const [projectModalVisible, setProjectModalVisible] = useState(false);
  const [editProject, setEditProject] = useState<Project | null>(null);

  // Profile editing state
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [emailInput, setEmailInput] = useState(userEmail);

  const saveProfile = () => {
    setUserName(nameInput.trim());
    setUserEmail(emailInput.trim());
    setEditingProfile(false);
  };

  const cancelProfile = () => {
    setNameInput(userName);
    setEmailInput(userEmail);
    setEditingProfile(false);
  };

  // Pay settings inline editing
  const [editingRate, setEditingRate] = useState(false);
  const [rateInput, setRateInput] = useState(String(hourlyRate));
  const [editingHours, setEditingHours] = useState(false);
  const [hoursInput, setHoursInput] = useState(String(weeklyTargetHours));

  const saveRate = () => { const v = parseFloat(rateInput.replace(',', '.')); if (!isNaN(v) && v >= 0) setHourlyRate(v); setEditingRate(false); };
  const saveHours = () => { const v = parseFloat(hoursInput); if (!isNaN(v) && v > 0) setWeeklyTargetHours(v); setEditingHours(false); };

  // Job start date picker state
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [tempStartDate, setTempStartDate] = useState(jobStartDate ? new Date(jobStartDate) : new Date());
  
  // Reminder time picker state
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [tempReminderTime, setTempReminderTime] = useState(new Date());

  const getReminderDate = () => {
    const [h, m] = reminderTime.split(':');
    const d = new Date();
    d.setHours(parseInt(h || '20', 10), parseInt(m || '0', 10), 0, 0);
    return d;
  };
  const jobStartDateObj = jobStartDate ? new Date(jobStartDate) : null;
  const jobStartDateLabel = jobStartDateObj
    ? jobStartDateObj.toLocaleDateString(language === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : t.job_start_date_none;

  const handleExportCSV = async () => {
    try { await exportCSV(entries, projects, currencySymbol, hourlyRate); }
    catch { Alert.alert('Fehler / Error', 'Export fehlgeschlagen / Export failed.'); }
  };

  const handleExportBackup = async () => {
    try {
      await exportBackup();
      trackEvent('backup_exported');
      logAppEvent('info', 'backup export completed');
    } catch {
      logAppEvent('error', 'backup export failed');
      Alert.alert(
        language === 'de' ? 'Fehler' : 'Error',
        language === 'de' ? 'Backup fehlgeschlagen.' : 'Backup failed.'
      );
    }
  };

  const handleToggleReminder = async (enabled: boolean) => {
    setReminderEnabled(enabled);
    if (enabled) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert(
          language === 'de' ? 'Berechtigung erforderlich' : 'Permission Required',
          language === 'de' 
            ? 'Bitte aktiviere die Benachrichtigungen in den Systemeinstellungen.' 
            : 'Please enable notifications in system settings.'
        );
        setReminderEnabled(false);
        return;
      }
    }
    trackEvent('reminder_toggled', { enabled });
    setTimeout(() => {
      scheduleDailyReminder();
    }, 100);
  };

  const handleSaveReminderTime = (date: Date) => {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    setReminderTime(`${hh}:${mm}`);
    setTimeout(() => {
      scheduleDailyReminder();
    }, 100);
  };

  const handleImportBackup = () => {
    Alert.alert(
      t.backup_confirm_title,
      t.backup_confirm_msg,
      [
        { text: t.cancel, style: 'cancel' },
        {
          text: language === 'de' ? 'Importieren' : 'Import',
          style: 'destructive',
          onPress: async () => {
            try {
              const success = await importBackup();
              if (success) {
                syncAnalyticsOptIn(useSettingsStore.getState().analyticsEnabled ?? true).catch(() => {});
                trackEvent('backup_imported');
                logAppEvent('info', 'backup import completed');
                Alert.alert(t.backup_success_title, t.backup_success_msg);
              }
            } catch {
              logAppEvent('warn', 'backup import rejected as invalid');
              Alert.alert(t.backup_invalid_title, t.backup_invalid_msg);
            }
          }
        }
      ]
    );
  };

  const handleShareApp = async (): Promise<void> => {
    try {
      const storeLink = StoreReview.storeUrl() ?? (Platform.OS === 'android' ? PLAY_STORE_URL : null);
      const payload = buildShareAppPayload(language, storeLink);
      const result = await Share.share({
        title: payload.title,
        message: payload.message,
      });
      if (result.action === Share.sharedAction) {
        trackEvent('app_shared', { source: 'settings' });
      }
    } catch {
      // Ignore native share cancellation/errors gracefully
    }
  };

  const cycleCurrency = () => {
    const opts = ['€', '$', '£', 'CHF'] as const;
    setCurrencySymbol(opts[(opts.indexOf(currencySymbol) + 1) % opts.length]);
  };

  const displayInitials = userName ? userName.slice(0, 2).toUpperCase() : '?';
  const displayName = userName || (language === 'de' ? 'Kein Name' : 'No name');
  const displayEmail = userEmail || (language === 'de' ? 'Keine E-Mail' : 'No email');

  const THEME_OPTIONS: { key: Theme; icon: string; label: string }[] = [
    { key: 'light', icon: '☀️', label: language === 'de' ? 'Hell' : 'Light' },
    { key: 'dark', icon: '🌙', label: language === 'de' ? 'Dunkel' : 'Dark' },
    { key: 'system', icon: '📱', label: language === 'de' ? 'Auto' : 'Auto' },
  ];

  const [langOpen, setLangOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  const LANG_OPTIONS = [
    { key: 'de' as Language, flag: '🇩🇪', label: 'Deutsch' },
    { key: 'en' as Language, flag: '🇬🇧', label: 'English' },
  ];
  const currentLang = LANG_OPTIONS.find(o => o.key === language)!;
  const currentTheme = THEME_OPTIONS.find(o => o.key === theme)!;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: C.background }]} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: C.onSurface }]}>Arbeitszeit Rechner</Text>
        <View style={[styles.avatar, { backgroundColor: C.primaryContainer }]}>
          <Text style={[styles.avatarText, { color: C.onPrimaryContainer }]}>{displayInitials}</Text>
        </View>
      </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

                {/* ── Profile Card ──────────────────────────── */}
        <View style={[styles.profileCard, { backgroundColor: C.surface, borderColor: C.cardBorder }]}>
          {!editingProfile && (
            <View style={[styles.profileAvatar, { backgroundColor: C.primaryContainer }]}>
              <Text style={[styles.profileAvatarText, { color: C.onPrimaryContainer }]}>{displayInitials}</Text>
            </View>
          )}

          {editingProfile ? (
                        /* Edit mode */
            <View style={styles.profileEditContainer}>
              <View style={[styles.profileInputRow, { borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}>
                <Ionicons name="person-outline" size={16} color={C.outline} />
                <TextInput
                  style={[styles.profileInput, { color: C.onSurface }]}
                  value={nameInput}
                  onChangeText={setNameInput}
                  placeholder={language === 'de' ? 'Vor- und Nachname' : 'Full name'}
                  placeholderTextColor={Colors.outline}
                  autoFocus
                  returnKeyType="next"
                />
              </View>
                            <View style={[styles.profileInputRow, { borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}>
                <Ionicons name="mail-outline" size={16} color={C.outline} />
                <TextInput
                  style={[styles.profileInput, { color: C.onSurface }]}
                  value={emailInput}
                  onChangeText={setEmailInput}
                  placeholder={language === 'de' ? 'E-Mail-Adresse' : 'Email address'}
                  placeholderTextColor={Colors.outline}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={saveProfile}
                />
              </View>
                            <View style={styles.profileEditActions}>
                <TouchableOpacity style={[styles.profileCancelBtn, { borderColor: C.cardBorder }]} onPress={cancelProfile}>
                  <Text style={[styles.profileCancelText, { color: C.onSurface }]}>{t.cancel}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.profileSaveBtn, { backgroundColor: C.actionBlue }]} onPress={saveProfile}>
                  <Text style={styles.profileSaveText}>{language === 'de' ? 'Speichern' : 'Save'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* View mode */
            <>
                            <View style={styles.profileInfo}>
                <Text style={[styles.profileName, { color: C.onSurface }]} numberOfLines={1}>{displayName}</Text>
                <Text style={[styles.profileEmail, { color: C.onSurfaceVariant }]} numberOfLines={1}>{displayEmail}</Text>
              </View>
              <TouchableOpacity
                style={styles.editIconBtn}
                onPress={() => { setNameInput(userName); setEmailInput(userEmail); setEditingProfile(true); }}
                hitSlop={16}
              >
                <Ionicons name="pencil-outline" size={18} color={Colors.actionBlue} />
              </TouchableOpacity>
            </>
          )}
        </View>

                                        {/* ── Language ──────────────────────────────── */}
        <Section title={t.language}>
          <TouchableOpacity style={styles.row} onPress={() => { setLangOpen(v => !v); setThemeOpen(false); }} activeOpacity={0.7}>
            <View style={styles.rowIcon}><Text style={{ fontSize: 20 }}>{currentLang.flag}</Text></View>
            <View style={styles.rowContent}><Text style={[styles.rowLabel, { color: C.onSurface }]}>{currentLang.label}</Text></View>
            <Ionicons name={langOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.outline} />
          </TouchableOpacity>
          {langOpen && LANG_OPTIONS.filter(o => o.key !== language).map(opt => (
            <TouchableOpacity key={opt.key}
              style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.cardBorder }]}
              onPress={() => { setLanguage(opt.key); setLangOpen(false); }}
            >
              <View style={styles.rowIcon}><Text style={{ fontSize: 20 }}>{opt.flag}</Text></View>
              <Text style={[styles.rowLabel, { color: C.onSurfaceVariant }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </Section>

                        {/* ── Appearance ───────────────────────────── */}
        <Section title={language === 'de' ? 'Erscheinungsbild' : 'Appearance'}>
          <TouchableOpacity style={styles.row} onPress={() => { setThemeOpen(v => !v); setLangOpen(false); }} activeOpacity={0.7}>
            <View style={styles.rowIcon}><Text style={{ fontSize: 20 }}>{currentTheme.icon}</Text></View>
            <View style={styles.rowContent}><Text style={[styles.rowLabel, { color: C.onSurface }]}>{currentTheme.label}</Text></View>
            <Ionicons name={themeOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.outline} />
          </TouchableOpacity>
          {themeOpen && THEME_OPTIONS.filter(o => o.key !== theme).map(opt => (
            <TouchableOpacity key={opt.key}
              style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.cardBorder }]}
              onPress={() => { setTheme(opt.key); setThemeOpen(false); }}
            >
              <View style={styles.rowIcon}><Text style={{ fontSize: 20 }}>{opt.icon}</Text></View>
              <Text style={[styles.rowLabel, { color: C.onSurfaceVariant }]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </Section>

                {/* ── Pay & Units ───────────────────────────── */}
        <Section title={t.currency_units}>
          {editingRate ? (
            <View style={[styles.inlineEdit, { backgroundColor: C.surface }]}>
              <Ionicons name="cash-outline" size={20} color={C.onSurfaceVariant} />
              <TextInput style={[styles.inlineInput, { color: C.onSurface, borderBottomColor: C.actionBlue }]} value={rateInput} onChangeText={setRateInput}
                keyboardType="decimal-pad" autoFocus onBlur={saveRate} onSubmitEditing={saveRate} />
              <Text style={[styles.rowValue, { color: C.onSurfaceVariant }]}>{currencySymbol}/h</Text>
            </View>
          ) : (
            <SettingsRow icon="cash-outline" label={t.my_hourly_rate}
              value={hourlyRate > 0 ? `${currencySymbol}${hourlyRate.toFixed(2)}/h` : '—'} onPress={() => { setRateInput(String(hourlyRate)); setEditingRate(true); }} />
          )}
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          {editingHours ? (
            <View style={[styles.inlineEdit, { backgroundColor: C.surface }]}>
              <Ionicons name="time-outline" size={20} color={C.onSurfaceVariant} />
              <TextInput style={[styles.inlineInput, { color: C.onSurface, borderBottomColor: C.actionBlue }]} value={hoursInput} onChangeText={setHoursInput}
                keyboardType="decimal-pad" autoFocus onBlur={saveHours} onSubmitEditing={saveHours} />
              <Text style={[styles.rowValue, { color: C.onSurfaceVariant }]}>h / {language === 'de' ? 'Woche' : 'week'}</Text>
            </View>
          ) : (
            <SettingsRow icon="timer-outline" label={language === 'de' ? 'Standard-Wochenziel' : 'Default Weekly Target'}
              value={`${weeklyTargetHours}h`} onPress={() => { setHoursInput(String(weeklyTargetHours)); setEditingHours(true); }} />
          )}
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          
          <View style={styles.workingDaysRow}>
            <Text style={[styles.workingDaysLabel, { color: C.onSurfaceVariant }]}>{language === 'de' ? 'Standard-Arbeitstage' : 'Default Working Days'}</Text>
            <View style={styles.daysContainer}>
              {[1, 2, 3, 4, 5, 6, 7].map(d => {
                const isActive = workingDays.includes(d);
                const dayLabel = language === 'de' ? ['M','D','M','D','F','S','S'][d-1] : ['M','T','W','T','F','S','S'][d-1];
                return (
                  <TouchableOpacity key={d} style={[styles.dayCircle, { backgroundColor: isActive ? C.actionBlue : C.surfaceContainerLow }]} onPress={() => {
                    if (isActive && workingDays.length > 1) setWorkingDays(workingDays.filter(day => day !== d));
                    else if (!isActive) setWorkingDays([...workingDays, d].sort());
                  }}>
                    <Text style={[styles.dayText, { color: isActive ? '#fff' : C.onSurface }]}>{dayLabel}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />

          <SettingsRow icon="swap-horizontal-outline" label={t.currency_symbol}
            value={currencySymbol} onPress={cycleCurrency} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow icon="time-outline" label={t.time_format}
            value={timeFormat === 'HH:MM' ? '8:30h' : '8.5h'} onPress={() => setTimeFormat(timeFormat === 'HH:MM' ? 'decimal' : 'HH:MM')} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow icon="cash-outline" label={t.show_earnings}
            sublabel={t.show_earnings_hint} toggle toggleValue={showEarnings} onToggle={setShowEarnings} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow icon="timer-outline" label={t.enable_timer}
            sublabel={t.enable_timer_hint} toggle toggleValue={enableTimer} onToggle={setEnableTimer} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow
            icon="calendar-outline"
            label={t.job_start_date}
            sublabel={t.job_start_date_hint}
            value={jobStartDateLabel}
            onPress={() => { setTempStartDate(jobStartDateObj ?? new Date()); setShowStartDatePicker(true); }}
          />
          {showStartDatePicker && Platform.OS === 'ios' && (
            <View style={[styles.iosPickerWrapper, { borderTopColor: C.cardBorder }]}>
              <View style={styles.iosPickerHeader}>
                <TouchableOpacity onPress={() => setShowStartDatePicker(false)}>
                  <Text style={[styles.iosPickerBtn, { color: C.outline }]}>{t.cancel}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setJobStartDate(tempStartDate.toISOString()); setShowStartDatePicker(false); }}>
                  <Text style={[styles.iosPickerBtn, { color: C.actionBlue, fontFamily: 'Outfit_600SemiBold' }]}>OK</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={tempStartDate}
                mode="date"
                display="spinner"
                onChange={(_, d) => d && setTempStartDate(d)}
                style={{ width: '100%' }}
                themeVariant={C.background === '#0F1117' ? 'dark' : 'light'}
                maximumDate={new Date()}
              />
            </View>
          )}
          {showStartDatePicker && Platform.OS === 'android' && (
            <DateTimePicker
              value={tempStartDate}
              mode="date"
              display="default"
              maximumDate={new Date()}
              onChange={(_, d) => { setShowStartDatePicker(false); if (d) setJobStartDate(d.toISOString()); }}
            />
          )}
        </Section>

        {/* ── Jobs & Aufträge ──────────────────────────── */}
        <Section title={language === 'de' ? 'Jobs & Aufträge' : 'Jobs & Employers'}>
          <View style={[styles.jobsSectionCard, { backgroundColor: C.surface }]}>
            {projects.length === 0 ? (
              <Text style={[styles.jobsEmpty, { color: C.onSurfaceVariant }]}>
                {language === 'de' ? 'Noch keine Jobs hinterlegt.' : 'No jobs added yet.'}
              </Text>
            ) : (
              projects.map(p => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  totalHours={getTotalHoursForProject(p.id)}
                  onEdit={() => { setEditProject(p); setProjectModalVisible(true); }}
                />
              ))
            )}
            <TouchableOpacity
              style={[styles.addJobBtn, { borderColor: C.actionBlue }]}
              onPress={() => { setEditProject(null); setProjectModalVisible(true); }}
            >
              <Ionicons name="add" size={18} color={C.actionBlue} />
              <Text style={[styles.addJobText, { color: C.actionBlue }]}>
                {language === 'de' ? 'Job hinzufügen' : 'Add job'}
              </Text>
            </TouchableOpacity>
          </View>
        </Section>

        {/* ── Data & Backup ─────────────────────────── */}
        <Section title={t.data_backup}>
          <SettingsRow icon="download-outline" label={t.export_csv} onPress={handleExportCSV} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow icon="cloud-upload-outline" label={t.backup_export_btn} sublabel={t.backup_export_hint} onPress={handleExportBackup} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow icon="cloud-download-outline" label={t.backup_import_btn} sublabel={t.backup_import_hint} onPress={handleImportBackup} />
          {__DEV__ && (
            <>
              <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
              <SettingsRow icon="flask-outline" label="Inject Sample Data" sublabel="Physio, last 2 months (20h/w)" onPress={() => { useTimeStore.getState().injectSampleData(); Alert.alert('Success', 'Injected sample data!'); }} />
            </>
          )}
        </Section>

        {/* ── Notifications ─────────────────────────── */}
        <Section title={t.notifications}>
          <SettingsRow icon="notifications-outline" label={t.push_notifications} sublabel={t.push_notifications_hint} toggle toggleValue={pushNotifications} onToggle={setPushNotifications} />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow icon="alarm-outline" label={t.reminder_daily} sublabel={t.reminder_daily_hint} toggle toggleValue={reminderEnabled} onToggle={handleToggleReminder} />
          {reminderEnabled && (
            <>
              <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
              <SettingsRow icon="time-outline" label={t.reminder_time} value={reminderTime} onPress={() => { setTempReminderTime(getReminderDate()); setShowReminderPicker(true); }} />
            </>
          )}
        </Section>

        {showReminderPicker && Platform.OS === 'ios' && (
          <View style={[styles.iosPickerWrapper, { borderTopColor: C.cardBorder }]}>
            <View style={styles.iosPickerHeader}>
              <TouchableOpacity onPress={() => setShowReminderPicker(false)}>
                <Text style={[styles.iosPickerBtn, { color: C.outline }]}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { handleSaveReminderTime(tempReminderTime); setShowReminderPicker(false); }}>
                <Text style={[styles.iosPickerBtn, { color: C.actionBlue, fontFamily: 'Outfit_600SemiBold' }]}>OK</Text>
              </TouchableOpacity>
            </View>
            <DateTimePicker
              value={tempReminderTime}
              mode="time"
              display="spinner"
              onChange={(_, d) => d && setTempReminderTime(d)}
              style={{ width: '100%' }}
              themeVariant={C.background === '#0F1117' ? 'dark' : 'light'}
            />
          </View>
        )}
        {showReminderPicker && Platform.OS === 'android' && (
          <DateTimePicker
            value={tempReminderTime}
            mode="time"
            display="default"
            onChange={(_, d) => { setShowReminderPicker(false); if (d) handleSaveReminderTime(d); }}
          />
        )}

        {/* ── App & Privacy ─────────────────────────── */}
        <Section title={t.app_share_section}>
          <SettingsRow
            icon="share-social-outline"
            label={t.share_app}
            sublabel={t.share_app_hint}
            onPress={handleShareApp}
          />
          <View style={[styles.divider, { backgroundColor: C.cardBorder }]} />
          <SettingsRow
            icon="analytics-outline"
            label={t.analytics_enabled}
            sublabel={t.analytics_enabled_hint}
            toggle
            toggleValue={analyticsEnabled ?? true}
            onToggle={setAnalyticsEnabled}
          />
        </Section>

                {/* ── ArbZG Info ────────────────────────────── */}
        <Section title={t.arbzg_title}>
          <View style={[styles.arbzgInfo, { backgroundColor: C.surface }]}>
            <Ionicons name="shield-checkmark-outline" size={20} color={C.actionBlue} />
            <Text style={[styles.arbzgText, { color: C.onSurfaceVariant }]}>{t.arbzg_hint}</Text>
          </View>
        </Section>

        <View style={{ height: 100 }} />
      </ScrollView>
      </KeyboardAvoidingView>
      <AddProjectModal
        visible={projectModalVisible}
        project={editProject}
        onClose={() => setProjectModalVisible(false)}
        onCreated={() => trackEvent('job_created', { source: 'settings' })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.containerPadding, paddingVertical: Spacing.sm },
  headerTitle: { fontFamily: 'Outfit_700Bold', fontSize: 20, color: Colors.onSurface },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'Outfit_600SemiBold', fontSize: 12 },
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.containerPadding, gap: Spacing.md },

    // Profile card
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.xl, padding: Spacing.md, borderWidth: 1, ...Shadow.level1 },
  profileAvatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  profileAvatarText: { fontFamily: 'Outfit_700Bold', fontSize: 20 },
  profileInfo: { flex: 1 },
  profileName: { fontFamily: 'Outfit_700Bold', fontSize: 18 },
  profileEmail: { fontFamily: 'Outfit_400Regular', fontSize: 13, marginTop: 2 },
  editIconBtn: { padding: 4 },

  // Profile edit mode
  profileEditContainer: { flex: 1, gap: Spacing.xs },
  profileInputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, borderWidth: 1, borderRadius: Radius.lg, paddingHorizontal: Spacing.sm, paddingVertical: 10 },
  profileInput: { flex: 1, fontFamily: 'Outfit_400Regular', fontSize: 15 },
  profileEditActions: { flexDirection: 'row', gap: Spacing.xs, marginTop: 4 },
  profileCancelBtn: { flex: 1, borderWidth: 1, borderRadius: Radius.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.xs, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  profileCancelText: { fontFamily: 'Outfit_500Medium', fontSize: 14 },
  profileSaveBtn: { flex: 2, borderRadius: Radius.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.xs, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  profileSaveText: { fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: '#fff' },

    // Section
  section: { gap: 6 },
  sectionTitle: { fontFamily: 'Outfit_600SemiBold', fontSize: 13, paddingHorizontal: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionCard: { borderRadius: Radius.xl, borderWidth: 1, ...Shadow.level1, overflow: 'hidden' },

  // Language
  langRow: { padding: Spacing.sm, gap: Spacing.xs },
  langBtn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm, borderRadius: Radius.lg, borderWidth: 1.5, minHeight: 56 },
  langFlag: { fontSize: 24 },
  langLabel: { fontFamily: 'Outfit_500Medium', fontSize: 16, flex: 1 },
  langLabelActive: { fontFamily: 'Outfit_700Bold' },

  // Theme picker
  themeRow: { flexDirection: 'row', padding: Spacing.sm, gap: Spacing.xs },
  themeBtn: { flex: 1, alignItems: 'center', gap: 4, padding: Spacing.sm, borderRadius: Radius.lg, borderWidth: 1.5, minHeight: 76, justifyContent: 'center' },
  themeEmoji: { fontSize: 22 },
  themeLabel: { fontFamily: 'Outfit_500Medium', fontSize: 12, textAlign: 'center' },

  // Settings rows
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 4, gap: Spacing.sm, minHeight: 56 },
  rowIcon: { width: 28, alignItems: 'center' },
  rowContent: { flex: 1 },
  rowLabel: { fontFamily: 'Outfit_500Medium', fontSize: 15 },
  rowSublabel: { fontFamily: 'Outfit_400Regular', fontSize: 12, marginTop: 1 },
  rowValue: { fontFamily: 'Outfit_400Regular', fontSize: 14 },
  dropdownContainer: { position: 'relative' },
  dropdownFloat: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    borderWidth: 1,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    zIndex: 99,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  dropdownItem: { borderTopWidth: StyleSheet.hairlineWidth },
  divider: { height: 1, marginLeft: Spacing.md + 28 + Spacing.sm },
  inlineEdit: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: Spacing.sm, minHeight: 56 },
  inlineInput: { flex: 1, fontFamily: 'Outfit_400Regular', fontSize: 15, borderBottomWidth: 1.5, paddingVertical: 2 },
  iosPickerWrapper: { borderTopWidth: 1 },
  iosPickerHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  iosPickerBtn: { fontFamily: 'Outfit_500Medium', fontSize: 15, paddingHorizontal: 4, paddingVertical: 4 },
  workingDaysRow: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  workingDaysLabel: { fontFamily: 'Outfit_500Medium', fontSize: 13, marginBottom: Spacing.xs },
  daysContainer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: 'Outfit_600SemiBold', fontSize: 14 },

  // ArbZG
  arbzgInfo: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start', padding: Spacing.md },
  arbzgText: { flex: 1, fontFamily: 'Outfit_400Regular', fontSize: 13, lineHeight: 20 },

  // Jobs section
  jobsSectionCard: { gap: Spacing.xs, padding: Spacing.xs },
  jobsEmpty: { fontFamily: 'Outfit_400Regular', fontSize: 14, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm },
  addJobBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: Radius.lg, paddingVertical: Spacing.sm, marginTop: Spacing.xs },
  addJobText: { fontFamily: 'Outfit_600SemiBold', fontSize: 14 },
});

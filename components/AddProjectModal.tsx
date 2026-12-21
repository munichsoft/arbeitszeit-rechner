import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  TextInput, ScrollView, Switch, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, Radius } from '../constants/spacing';
import { useTimeStore, type Project } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTranslation } from '../hooks/useTranslation';
import { useThemeColors } from '../hooks/useThemeColors';
import DateTimePicker from '@react-native-community/datetimepicker';
import { formatGermanDate } from '../utils/formatTime';

const PROJECT_COLORS = ['#2170E4', '#0058BE', '#1A7A4A', '#B45309', '#BA1A1A', '#75777D'];

const JOB_TYPES = [
  { emoji: '🏥', label: 'Klinik / Clinic' },
  { emoji: '💆', label: 'Physio / Therapy' },
  { emoji: '🏠', label: 'Pflege / Home Care' },
  { emoji: '🧹', label: 'Reinigung / Cleaning' },
  { emoji: '👶', label: 'Kinderbetreuung / Childcare' },
  { emoji: '📋', label: 'Büro / Office' },
];

interface AddProjectModalProps {
  visible: boolean;
  project?: Project | null;
  onClose: () => void;
  onCreated?: (project: Project) => void;
}

const DEFAULT_PROJECT_COLOR = PROJECT_COLORS[0] ?? '#2170E4';

export default function AddProjectModal({ visible, project, onClose, onCreated }: AddProjectModalProps): React.JSX.Element {
  const t = useTranslation();
  const C = useThemeColors();
  const { addProject, updateProject, deleteProject } = useTimeStore();
  const { language } = useSettingsStore();

  const [name, setName] = useState(project?.name ?? '');
  const [client, setClient] = useState(project?.client ?? '');
  const [rate, setRate] = useState(String(project?.hourlyRate ?? ''));
  const [billable, setBillable] = useState(project?.billable ?? true);
  const [selectedColor, setSelectedColor] = useState(project?.color ?? DEFAULT_PROJECT_COLOR);
  const [selectedType, setSelectedType] = useState(0);
  const [targetHours, setTargetHours] = useState(String(project?.weeklyTargetHours ?? ''));
  const [workingDays, setWorkingDays] = useState<number[]>(project?.workingDays ?? []);
  const [startDate, setStartDate] = useState<string | null>(project?.startDate ?? null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  React.useEffect(() => {
    if (project) {
      setName(project.name); setClient(project.client);
      setRate(String(project.hourlyRate)); setBillable(project.billable);
      setSelectedColor(project.color);
      setTargetHours(String(project?.weeklyTargetHours ?? ''));
      setWorkingDays(project.workingDays ?? []);
      setStartDate(project.startDate ?? null);
    } else {
      setName(''); setClient(''); setRate(''); setBillable(true); setSelectedColor(DEFAULT_PROJECT_COLOR);
      setTargetHours(''); setWorkingDays([]); setStartDate(null);
    }
  }, [project, visible]);

  const handleSave = () => {
    const data = {
      name: name.trim(),
      client: client.trim().toUpperCase(),
      hourlyRate: Number(rate) || 0,
      billable, color: selectedColor,
      weeklyTargetHours: targetHours ? Number(targetHours) : undefined,
      workingDays: workingDays.length > 0 ? workingDays : undefined,
      startDate: startDate ?? undefined,
    };
    if (project) {
      updateProject(project.id, data);
    } else {
      const created = addProject(data);
      onCreated?.(created);
    }
    onClose();
  };

  const handleDelete = () => {
    if (!project) return;
    Alert.alert(
      language === 'en' ? 'Delete Job' : 'Auftrag löschen',
      language === 'en' ? `"${project.name}" will be permanently deleted.` : `"${project.name}" wird unwiderruflich gelöscht.`,
      [
        { text: t.cancel, style: 'cancel' },
        { text: language === 'en' ? 'Delete' : 'Löschen', style: 'destructive', onPress: () => { deleteProject(project.id); onClose(); } },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: C.background }]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.header}>
            <View style={styles.titleContainer}>
              <Text style={[styles.title, { color: C.onSurface }]}>{project ? t.edit_job : t.new_job}</Text>
            </View>
            <View style={styles.headerActions}>
            {project && (
              <TouchableOpacity onPress={handleDelete} hitSlop={16} style={styles.deleteIconBtn}>
                <Ionicons name="trash-outline" size={22} color={C.error} />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onClose} hitSlop={16}>
              <Ionicons name="close" size={26} color={C.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.formCard}>

            {/* Job type */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>Art der Tätigkeit / Job Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeRow}>
                {JOB_TYPES.map((jt, idx) => (
                  <TouchableOpacity key={idx}
                    style={[styles.typeChip, { borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }, idx === selectedType && { borderColor: C.actionBlue, backgroundColor: C.surface }]}
                    onPress={() => setSelectedType(idx)}>
                    <Text style={styles.typeEmoji}>{jt.emoji}</Text>
                    <Text style={[styles.typeLabel, { color: idx === selectedType ? C.actionBlue : C.onSurfaceVariant }, idx === selectedType && styles.typeLabelActive]} numberOfLines={1}>
                      {jt.label.split(' / ')[0]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Job name */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{t.job_name}</Text>
              <TextInput style={[styles.input, { color: C.onSurface, borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}
                value={name} onChangeText={setName} placeholder={t.job_name_placeholder} placeholderTextColor={C.outline} />
            </View>

            {/* Employer */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{t.employer_name}</Text>
              <TextInput style={[styles.input, { color: C.onSurface, borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}
                value={client} onChangeText={setClient} placeholder={t.employer_placeholder} placeholderTextColor={C.outline} autoCapitalize="words" />
            </View>

            {/* Rate */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{t.hourly_rate_label}</Text>
              <TextInput style={[styles.input, { color: C.onSurface, borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}
                value={rate} onChangeText={setRate} placeholder="z. B. 18,00" placeholderTextColor={C.outline} keyboardType="decimal-pad" />
            </View>

            {/* Target Hours */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{language === 'de' ? 'Wochenziel in Stunden (Optional)' : 'Weekly Target Hours (Optional)'}</Text>
              <TextInput style={[styles.input, { color: C.onSurface, borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}
                value={targetHours} onChangeText={setTargetHours} placeholder={language === 'de' ? 'z. B. 20' : 'e.g. 20'} placeholderTextColor={C.outline} keyboardType="decimal-pad" />
            </View>

            {/* Working Days */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{language === 'de' ? 'Arbeitstage (Optional)' : 'Working Days (Optional)'}</Text>
              <View style={styles.daysContainer}>
                {[1, 2, 3, 4, 5, 6, 7].map(d => {
                  const isActive = workingDays.includes(d);
                  const dayLabel = language === 'de' ? ['M','D','M','D','F','S','S'][d-1] : ['M','T','W','T','F','S','S'][d-1];
                  return (
                    <TouchableOpacity key={d} style={[styles.dayCircle, { backgroundColor: isActive ? C.actionBlue : C.surfaceContainerLow }]} onPress={() => {
                      if (isActive) setWorkingDays(workingDays.filter(day => day !== d));
                      else setWorkingDays([...workingDays, d].sort());
                    }}>
                      <Text style={[styles.dayText, { color: isActive ? '#fff' : C.onSurface }]}>{dayLabel}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Color */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{t.color}</Text>
              <View style={styles.colorRow}>
                {PROJECT_COLORS.map(c => (
                  <TouchableOpacity key={c}
                    style={[styles.colorSwatch, { backgroundColor: c }, c === selectedColor && { borderWidth: 3, borderColor: C.onSurface }]}
                    onPress={() => setSelectedColor(c)}>
                    {c === selectedColor && <Ionicons name="checkmark" size={16} color="#fff" />}
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Start Date */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: C.onSurface }]}>{language === 'de' ? 'Startdatum (Optional)' : 'Start Date (Optional)'}</Text>
              <TouchableOpacity
                style={[styles.input, { borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow, justifyContent: 'center' }]}
                onPress={() => setShowDatePicker(true)}
              >
                <Text style={{ color: startDate ? C.onSurface : C.outline }}>
                  {startDate ? formatGermanDate(new Date(startDate)) : (language === 'de' ? 'Auswählen...' : 'Select...')}
                </Text>
              </TouchableOpacity>
              {startDate && (
                <TouchableOpacity onPress={() => setStartDate(null)} style={{ position: 'absolute', right: 16, top: 40 }}>
                  <Ionicons name="close-circle" size={20} color={C.outline} />
                </TouchableOpacity>
              )}
            </View>

            {showDatePicker && (
              <>
                <DateTimePicker
                  value={startDate ? new Date(startDate) : new Date()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, date) => {
                    if (Platform.OS === 'android') setShowDatePicker(false);
                    if (date) setStartDate(date.toISOString());
                  }}
                />
                {Platform.OS === 'ios' && (
                  <TouchableOpacity style={{ alignSelf: 'flex-end', marginBottom: Spacing.sm, marginRight: Spacing.md }} onPress={() => setShowDatePicker(false)}>
                    <Text style={{ color: C.actionBlue, fontFamily: 'Outfit_600SemiBold', fontSize: 16 }}>{language === 'de' ? 'Fertig' : 'Done'}</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            {/* Billable */}
            <View style={[styles.toggleRow, { borderColor: C.cardBorder, backgroundColor: C.surfaceContainerLow }]}>
              <View>
                <Text style={[styles.toggleLabel, { color: C.onSurface }]}>{t.billable}</Text>
                <Text style={[styles.toggleSub, { color: C.onSurfaceVariant }]}>{t.billable_hint}</Text>
              </View>
              <Switch value={billable} onValueChange={setBillable}
                trackColor={{ false: C.surfaceContainerHighest, true: C.actionBlue }}
                thumbColor={C.surface} />
            </View>
          </View>
        </ScrollView>

          <View style={[styles.actions, { backgroundColor: C.background, borderTopColor: C.cardBorder }]}>
          <TouchableOpacity style={[styles.cancelBtn, { borderColor: C.cardBorder }]} onPress={onClose}>
            <Text style={[styles.cancelText, { color: C.onSurface }]}>{t.cancel}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: C.actionBlue }]} onPress={handleSave}>
            <Text style={styles.saveText}>{project ? t.save_entry : t.add_job}</Text>
          </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, minHeight: 60 },
  titleContainer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', zIndex: -1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  deleteIconBtn: { padding: 4 },
  title: { fontFamily: 'Outfit_600SemiBold', fontSize: 22 },
  scroll: { flex: 1, padding: Spacing.md },
  formCard: { gap: Spacing.md },
  field: { gap: 4 },
  label: { fontFamily: 'Outfit_500Medium', fontSize: 13 },
  input: { borderWidth: 1, borderRadius: Radius.lg, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm + 4, fontFamily: 'Outfit_400Regular', fontSize: 15, minHeight: 52 },
  typeRow: { gap: Spacing.xs, paddingVertical: 4 },
  typeChip: { alignItems: 'center', paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: Radius.lg, borderWidth: 1.5, minWidth: 72 },
  typeEmoji: { fontSize: 22, marginBottom: 2 },
  typeLabel: { fontFamily: 'Outfit_400Regular', fontSize: 11, textAlign: 'center' },
  typeLabelActive: { fontFamily: 'Outfit_500Medium' },
  colorRow: { flexDirection: 'row', gap: Spacing.sm },
  colorSwatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.sm, minHeight: 64 },
  toggleLabel: { fontFamily: 'Outfit_500Medium', fontSize: 15 },
  toggleSub: { fontFamily: 'Outfit_400Regular', fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.xl, borderTopWidth: StyleSheet.hairlineWidth },
  cancelBtn: { flex: 1, borderWidth: 1, borderRadius: Radius.lg, paddingVertical: Spacing.sm + 2, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  cancelText: { fontFamily: 'Outfit_500Medium', fontSize: 14 },
  saveBtn: { flex: 1, borderRadius: Radius.lg, paddingVertical: Spacing.sm + 2, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  saveText: { fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: '#fff' },
  daysContainer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: 'Outfit_600SemiBold', fontSize: 14 },
});

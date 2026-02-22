import React, { useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Platform,
    Alert,
    TextInput,
    KeyboardAvoidingView,
} from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withRepeat,
    withTiming,
    withSequence,
    Easing,
} from 'react-native-reanimated';
import { FlashList } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Header, Badge } from '@/components/ui';
import { Colors, Typography, Spacing, Radius, Shadows } from '@/constants/theme';
import { useThemeColors } from '@/constants/useThemeColors';
import { useDatabase } from '@/src/providers/DatabaseProvider';
import { useActiveSession, TranscriptEntry } from '@/src/hooks/useActiveSession';
import type { EntityType } from '@/src/types';

const ENTITY_COLORS: Record<EntityType, string> = {
    symptom: Colors.entitySymptom,
    medication: Colors.entityMedication,
    condition: Colors.entityCondition,
    vital: Colors.entityVital,
    duration: Colors.entityCondition,
    procedure: Colors.entityMedication,
};

function getConfidenceColor(confidence: number): string {
    if (confidence >= 0.9) return Colors.statusGreen;
    if (confidence >= 0.75) return Colors.statusAmber;
    return Colors.statusRed;
}

// ─── Waveform Bar ───────────────────────────────────
function WaveformBar({ color }: { color: string }) {
    const height = useSharedValue(4);

    useEffect(() => {
        height.value = withRepeat(
            withSequence(
                withTiming(8 + Math.random() * 24, {
                    duration: 300 + Math.random() * 200,
                    easing: Easing.inOut(Easing.ease),
                }),
                withTiming(4 + Math.random() * 8, {
                    duration: 200 + Math.random() * 200,
                    easing: Easing.inOut(Easing.ease),
                })
            ),
            -1,
            true
        );
    }, []);

    const animatedStyle = useAnimatedStyle(() => ({
        height: height.value,
    }));

    return (
        <Animated.View
            style={[{ width: 3, borderRadius: 1.5, backgroundColor: color, marginHorizontal: 1 }, animatedStyle]}
        />
    );
}

// ─── Transcript Bubble ──────────────────────────────
function SessionBubble({ item }: { item: TranscriptEntry }) {
    const colors = useThemeColors();
    const isDR = item.speaker === 'DR';

    const renderTextWithEntities = () => {
        if (item.entities.length === 0) {
            return <Text style={[styles.bubbleText, { color: colors.textPrimary }]}>{item.text}</Text>;
        }

        let lastIndex = 0;
        const parts: React.ReactNode[] = [];

        item.entities.forEach((entity, idx) => {
            const entityIndex = item.text.toLowerCase().indexOf(entity.text.toLowerCase(), lastIndex);
            if (entityIndex === -1) return;

            if (entityIndex > lastIndex) {
                parts.push(
                    <Text key={`pre-${idx}`} style={[styles.bubbleText, { color: colors.textPrimary }]}>
                        {item.text.substring(lastIndex, entityIndex)}
                    </Text>
                );
            }

            parts.push(
                <Text
                    key={`entity-${idx}`}
                    style={[
                        styles.bubbleText,
                        styles.entityText,
                        { color: colors.textPrimary, backgroundColor: ENTITY_COLORS[entity.type] },
                    ]}
                >
                    {item.text.substring(entityIndex, entityIndex + entity.text.length)}
                </Text>
            );

            lastIndex = entityIndex + entity.text.length;
        });

        if (lastIndex < item.text.length) {
            parts.push(
                <Text key="end" style={[styles.bubbleText, { color: colors.textPrimary }]}>
                    {item.text.substring(lastIndex)}
                </Text>
            );
        }

        return <Text>{parts}</Text>;
    };

    return (
        <View style={[styles.bubbleContainer, isDR ? styles.bubbleRight : styles.bubbleLeft]}>
            <View
                style={[
                    styles.bubble,
                    { backgroundColor: colors.surface, borderLeftColor: isDR ? colors.primary : colors.secondary },
                ]}
            >
                <View style={styles.bubbleHeader}>
                    <Text style={[styles.speakerLabel, { color: isDR ? colors.primary : colors.secondary }]}>
                        {isDR ? 'Clinician' : 'Patient'}
                    </Text>
                    <View style={styles.bubbleHeaderRight}>
                        <View style={[styles.confidenceDot, { backgroundColor: getConfidenceColor(item.confidence) }]} />
                        <Text style={[styles.timestamp, { color: colors.textTertiary }]}>{item.timestamp}</Text>
                    </View>
                </View>
                {renderTextWithEntities()}
            </View>
        </View>
    );
}

// ─── Pre-Session Setup ──────────────────────────────
function PreSessionView({
    onStart,
    colors,
}: {
    onStart: (name: string, lang: string, specialty: string) => void;
    colors: any;
}) {
    const [patientName, setPatientName] = React.useState('');
    const [selectedLang, setSelectedLang] = React.useState('en');
    const [selectedSpecialty, setSelectedSpecialty] = React.useState('general');

    const LANGS = [
        { code: 'en', label: 'English' },
        { code: 'es', label: 'Spanish' },
        { code: 'ar', label: 'Arabic' },
        { code: 'ht', label: 'Haitian Cr.' },
        { code: 'vi', label: 'Vietnamese' },
        { code: 'km', label: 'Khmer' },
        { code: 'ru', label: 'Russian' },
    ];

    const SPECIALTIES = [
        { code: 'general', label: 'General' },
        { code: 'cardiology', label: 'Cardiology' },
        { code: 'er', label: 'ER' },
        { code: 'hospice', label: 'Hospice' },
        { code: 'palliative', label: 'Palliative' },
    ];

    return (
        <KeyboardAvoidingView
            style={styles.preSessionContainer}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <View style={styles.preSessionContent}>
                <View style={[styles.preSessionIcon, { backgroundColor: colors.primary + '15' }]}>
                    <Ionicons name="mic" size={40} color={colors.primary} />
                </View>
                <Text style={[styles.preSessionTitle, { color: colors.textPrimary }]}>
                    New Recording Session
                </Text>
                <Text style={[styles.preSessionSubtitle, { color: colors.textSecondary }]}>
                    Configure session parameters before recording
                </Text>

                {/* Patient Name */}
                <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>PATIENT NAME</Text>
                    <TextInput
                        style={[styles.textInput, { backgroundColor: colors.surfaceElevated, color: colors.textPrimary, borderColor: colors.border }]}
                        placeholder="Enter patient name..."
                        placeholderTextColor={colors.textTertiary}
                        value={patientName}
                        onChangeText={setPatientName}
                    />
                </View>

                {/* Language */}
                <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>PATIENT LANGUAGE</Text>
                    <View style={styles.chipRow}>
                        {LANGS.map((lang) => (
                            <TouchableOpacity
                                key={lang.code}
                                style={[
                                    styles.chip,
                                    {
                                        backgroundColor: selectedLang === lang.code ? colors.secondary : colors.surfaceElevated,
                                        borderColor: selectedLang === lang.code ? colors.secondary : colors.border,
                                    },
                                ]}
                                onPress={() => setSelectedLang(lang.code)}
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        { color: selectedLang === lang.code ? '#FFFFFF' : colors.textSecondary },
                                    ]}
                                >
                                    {lang.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Specialty */}
                <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>SPECIALTY</Text>
                    <View style={styles.chipRow}>
                        {SPECIALTIES.map((spec) => (
                            <TouchableOpacity
                                key={spec.code}
                                style={[
                                    styles.chip,
                                    {
                                        backgroundColor: selectedSpecialty === spec.code ? colors.primary : colors.surfaceElevated,
                                        borderColor: selectedSpecialty === spec.code ? colors.primary : colors.border,
                                    },
                                ]}
                                onPress={() => setSelectedSpecialty(spec.code)}
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        { color: selectedSpecialty === spec.code ? '#FFFFFF' : colors.textSecondary },
                                    ]}
                                >
                                    {spec.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Start Button */}
                <TouchableOpacity
                    style={[styles.startButton, { backgroundColor: colors.primary }]}
                    activeOpacity={0.8}
                    onPress={() => onStart(patientName || 'New Patient', selectedLang, selectedSpecialty)}
                >
                    <Ionicons name="mic" size={24} color="#FFFFFF" />
                    <Text style={styles.startButtonText}>Start Recording</Text>
                </TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
    );
}

// ─── Main Session Screen ────────────────────────────
export default function SessionScreen() {
    const colors = useThemeColors();
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { refresh } = useDatabase();
    const flashListRef = useRef<any>(null);

    const {
        session,
        isRecording,
        isPaused,
        elapsedSeconds,
        transcript,
        detectedLang,
        langConfidence,
        isTranscribing,
        formatTime,
        startSession,
        togglePause,
        flagPosition,
        endSession,
    } = useActiveSession();

    // Auto-scroll transcript
    useEffect(() => {
        if (transcript.length > 0 && flashListRef.current) {
            setTimeout(() => {
                flashListRef.current?.scrollToEnd({ animated: true });
            }, 100);
        }
    }, [transcript.length]);

    const handleStart = useCallback(async (name: string, lang: string, specialty: string) => {
        // Check biometric auth if enabled
        try {
            const LocalAuth = require('expo-local-authentication');
            const { getSettings } = require('@/src/stores/settingsStore');
            const settings = await getSettings();
            if (settings.biometricEnabled) {
                const compatible = await LocalAuth.hasHardwareAsync();
                const enrolled = await LocalAuth.isEnrolledAsync();
                if (compatible && enrolled) {
                    const result = await LocalAuth.authenticateAsync({
                        promptMessage: 'Verify identity to start session',
                        cancelLabel: 'Cancel',
                    });
                    if (!result.success) {
                        Alert.alert('Authentication Required', 'Biometric verification is required to start a session.');
                        return;
                    }
                }
            }
        } catch (err) {
            console.warn('Biometric check failed, proceeding:', err);
        }
        startSession({ name, lang, specialty });
    }, [startSession]);

    const handleEnd = useCallback(async () => {
        Alert.alert(
            'End Session',
            'This will finalize the recording and generate clinical notes. Continue?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'End Session',
                    style: 'destructive',
                    onPress: async () => {
                        await endSession();
                        refresh();
                    },
                },
            ]
        );
    }, [endSession, refresh]);

    // Pulse animation for recording indicator
    const pulseOpacity = useSharedValue(1);
    useEffect(() => {
        if (isRecording && !isPaused) {
            pulseOpacity.value = withRepeat(
                withSequence(
                    withTiming(0.3, { duration: 800 }),
                    withTiming(1, { duration: 800 })
                ),
                -1,
                false
            );
        } else {
            pulseOpacity.value = withTiming(1, { duration: 200 });
        }
    }, [isRecording, isPaused]);

    const pulseStyle = useAnimatedStyle(() => ({
        opacity: pulseOpacity.value,
    }));

    // ─── Pre-Session View ─────────
    if (!isRecording && transcript.length === 0) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <Header title="New Session" subtitle="Session Setup" />
                <PreSessionView onStart={handleStart} colors={colors} />
            </View>
        );
    }

    // ─── Post-Session View ────────
    if (!isRecording && transcript.length > 0) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <Header title="Session Complete" subtitle={`${formatTime(elapsedSeconds)} recorded`} />
                <View style={styles.completeContainer}>
                    <View style={[styles.completeIcon, { backgroundColor: Colors.statusGreen + '15' }]}>
                        <Ionicons name="checkmark-circle" size={48} color={Colors.statusGreen} />
                    </View>
                    <Text style={[styles.completeTitle, { color: colors.textPrimary }]}>
                        Session Saved
                    </Text>
                    <Text style={[styles.completeSubtitle, { color: colors.textSecondary }]}>
                        {transcript.length} utterances recorded and saved to database.
                        Clinical notes have been generated.
                    </Text>
                    <TouchableOpacity
                        style={[styles.viewNotesButton, { backgroundColor: colors.primary }]}
                        onPress={() => router.push('/(tabs)/sessions')}
                    >
                        <Text style={styles.viewNotesText}>View in History</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.newSessionButton, { borderColor: colors.primary }]}
                        onPress={() => {
                            // Reset for new session
                            router.replace('/(tabs)/session');
                        }}
                    >
                        <Text style={[styles.newSessionText, { color: colors.primary }]}>New Session</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    // ─── Active Recording View ────
    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <Header
                title="Active Session"
                subtitle={formatTime(elapsedSeconds)}
                rightElement={
                    <TouchableOpacity style={styles.stopPill} onPress={handleEnd}>
                        <Ionicons name="stop" size={14} color="#FFFFFF" />
                        <Text style={styles.stopText}>Stop</Text>
                    </TouchableOpacity>
                }
            />

            {/* Waveform Strip */}
            <View style={[styles.waveformContainer, { backgroundColor: colors.surface }]}>
                <View style={styles.waveformRow}>
                    <View style={styles.waveformChannel}>
                        <Text style={[styles.channelLabel, { color: colors.primary }]}>DR</Text>
                        <View style={styles.waveformBars}>
                            {Array.from({ length: 20 }).map((_, i) => (
                                <WaveformBar key={`dr-${i}`} color={colors.primary} />
                            ))}
                        </View>
                    </View>
                    <View style={[styles.waveformDivider, { backgroundColor: colors.divider }]} />
                    <View style={styles.waveformChannel}>
                        <Text style={[styles.channelLabel, { color: colors.secondary }]}>PT</Text>
                        <View style={styles.waveformBars}>
                            {Array.from({ length: 20 }).map((_, i) => (
                                <WaveformBar key={`pt-${i}`} color={colors.secondary} />
                            ))}
                        </View>
                    </View>
                </View>

                <View style={styles.badgeRow}>
                    <Animated.View style={[styles.recordingIndicator, pulseStyle]}>
                        <View style={styles.recordingDot} />
                        <Text style={styles.recordingText}>{isPaused ? 'PAUSED' : 'RECORDING'}</Text>
                    </Animated.View>
                    <Badge label={`${detectedLang.toUpperCase()}  ${langConfidence}%`} variant="info" />
                </View>
            </View>

            {/* Transcript Feed — FlashList */}
            <View style={{ flex: 1 }}>
                <FlashList
                    ref={flashListRef}
                    data={transcript}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => <SessionBubble item={item} />}
                    contentContainerStyle={styles.transcriptContent}
                    ListEmptyComponent={
                        <View style={styles.emptyTranscript}>
                            <Ionicons name="chatbubble-ellipses-outline" size={36} color={colors.textTertiary} />
                            <Text style={[styles.emptyTranscriptText, { color: colors.textTertiary }]}>
                                Listening... Transcript will appear here.
                            </Text>
                        </View>
                    }
                />
            </View>

            {/* Bottom Toolbar */}
            <View style={[styles.toolbar, { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 8) }]}>
                <TouchableOpacity
                    style={[styles.toolbarButton, { borderColor: colors.border }]}
                    onPress={togglePause}
                >
                    <Ionicons name={isPaused ? 'play' : 'pause'} size={22} color={colors.textSecondary} />
                    <Text style={[styles.toolbarLabel, { color: colors.textSecondary }]}>
                        {isPaused ? 'Resume' : 'Pause'}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.endButton, { backgroundColor: colors.primary }]}
                    onPress={handleEnd}
                >
                    <Ionicons name="stop-circle" size={22} color="#FFFFFF" />
                    <Text style={styles.endLabel}>End Session</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.toolbarButton, { borderColor: colors.border }]}
                    onPress={flagPosition}
                >
                    <Ionicons name="flag-outline" size={22} color={colors.textSecondary} />
                    <Text style={[styles.toolbarLabel, { color: colors.textSecondary }]}>Flag</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    // Pre-session
    preSessionContainer: { flex: 1, justifyContent: 'center' },
    preSessionContent: { alignItems: 'center', paddingHorizontal: Spacing.lg },
    preSessionIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
    preSessionTitle: { ...Typography.h1, textAlign: 'center' },
    preSessionSubtitle: { ...Typography.body, textAlign: 'center', marginTop: Spacing.xs, marginBottom: Spacing.lg },
    fieldGroup: { width: '100%', marginBottom: Spacing.md },
    fieldLabel: { ...Typography.badge, marginBottom: Spacing.sm, marginLeft: Spacing.xs },
    textInput: {
        height: 48, borderRadius: Radius.md, paddingHorizontal: Spacing.md,
        borderWidth: 1, ...Typography.body, width: '100%',
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
    chip: {
        paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs + 2,
        borderRadius: Radius.pill, borderWidth: 1,
    },
    chipText: { ...Typography.caption, fontWeight: '600' },
    startButton: {
        flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
        paddingVertical: Spacing.md, paddingHorizontal: Spacing.xl,
        borderRadius: Radius.md, marginTop: Spacing.lg, ...Shadows.elevated,
    },
    startButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
    // Complete
    completeContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.lg },
    completeIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
    completeTitle: { ...Typography.h1, textAlign: 'center' },
    completeSubtitle: { ...Typography.body, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22, marginBottom: Spacing.lg },
    viewNotesButton: { paddingVertical: Spacing.md, paddingHorizontal: Spacing.xxl, borderRadius: Radius.md, marginBottom: Spacing.md },
    viewNotesText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
    newSessionButton: { paddingVertical: Spacing.md, paddingHorizontal: Spacing.xxl, borderRadius: Radius.md, borderWidth: 2 },
    newSessionText: { fontWeight: '700', fontSize: 16 },
    // Waveform
    waveformContainer: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.sm, borderBottomWidth: 1, borderBottomColor: '#E9ECEF' },
    waveformRow: { flexDirection: 'row', alignItems: 'center', height: 48 },
    waveformChannel: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    channelLabel: { ...Typography.badge, width: 24 },
    waveformBars: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 36 },
    waveformDivider: { width: 1, height: 32, marginHorizontal: Spacing.sm },
    badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.xs },
    recordingIndicator: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    recordingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.statusRed },
    recordingText: { ...Typography.badge, color: Colors.statusRed },
    // Transcript
    transcriptContent: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, paddingBottom: Spacing.xl },
    emptyTranscript: { alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.xxl, gap: Spacing.sm },
    emptyTranscriptText: { ...Typography.body, textAlign: 'center' },
    bubbleContainer: { marginBottom: Spacing.sm },
    bubbleLeft: { alignItems: 'flex-start', paddingRight: Spacing.xl },
    bubbleRight: { alignItems: 'flex-end', paddingLeft: Spacing.xl },
    bubble: { borderLeftWidth: 3, borderRadius: Radius.md, padding: Spacing.sm + 4, maxWidth: '100%', ...Shadows.card },
    bubbleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.xs },
    speakerLabel: { ...Typography.badge, fontWeight: '700' },
    bubbleHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    confidenceDot: { width: 6, height: 6, borderRadius: 3 },
    timestamp: { ...Typography.caption, fontSize: 11 },
    bubbleText: { ...Typography.body, lineHeight: 22 },
    entityText: { borderRadius: 3, paddingHorizontal: 2, overflow: 'hidden' },
    // Toolbar
    toolbar: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
        borderTopWidth: 1, borderTopColor: '#E9ECEF', gap: Spacing.sm,
    },
    toolbarButton: { alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: Radius.md, borderWidth: 1, flex: 1 },
    toolbarLabel: { ...Typography.caption, fontSize: 11, marginTop: 2 },
    endButton: { alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.sm + 2, paddingHorizontal: Spacing.lg, borderRadius: Radius.md, flexDirection: 'row', gap: 6, flex: 1.5 },
    endLabel: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    stopPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
    stopText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
});

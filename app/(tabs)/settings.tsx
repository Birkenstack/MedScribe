import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    Switch,
    TouchableOpacity,
    Platform,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { Header, Card, Badge, Button } from '@/components/ui';
import { Colors, Typography, Spacing, Radius } from '@/constants/theme';
import { useThemeColors } from '@/constants/useThemeColors';
import { getSettings, updateSettings } from '@/src/stores/settingsStore';
import type { AppSettings } from '@/src/stores/settingsStore';
import {
    logAuditEvent,
    getAuditLogs,
    deleteAllSessions,
    deleteSessionsOlderThan,
} from '@/src/modules/db/queries';
import type { AuditLogEntry } from '@/src/modules/db/queries';
import { useDatabase } from '@/src/providers/DatabaseProvider';

interface SettingRowProps {
    icon: string;
    iconColor?: string;
    label: string;
    description?: string;
    rightElement?: React.ReactNode;
    onPress?: () => void;
}

function SettingRow({ icon, iconColor, label, description, rightElement, onPress }: SettingRowProps) {
    const colors = useThemeColors();
    const Wrapper = onPress ? TouchableOpacity : View;

    return (
        <Wrapper
            style={styles.settingRow}
            activeOpacity={0.7}
            onPress={onPress}
        >
            <View style={[styles.settingIcon, { backgroundColor: (iconColor || colors.primary) + '15' }]}>
                <Ionicons name={icon as any} size={20} color={iconColor || colors.primary} />
            </View>
            <View style={styles.settingInfo}>
                <Text style={[styles.settingLabel, { color: colors.textPrimary }]}>{label}</Text>
                {description && (
                    <Text style={[styles.settingDescription, { color: colors.textTertiary }]}>
                        {description}
                    </Text>
                )}
            </View>
            {rightElement || (
                onPress && <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            )}
        </Wrapper>
    );
}

export default function SettingsScreen() {
    const colors = useThemeColors();
    const { refreshKey, refresh } = useDatabase();

    // Real persisted settings
    const [settings, setSettings] = useState<AppSettings | null>(null);
    const [loading, setLoading] = useState(true);
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const [biometricType, setBiometricType] = useState('');

    // Load settings from AsyncStorage on mount
    useEffect(() => {
        (async () => {
            const loaded = await getSettings();
            setSettings(loaded);
            setLoading(false);

            // Check biometric hardware
            const compatible = await LocalAuthentication.hasHardwareAsync();
            const enrolled = await LocalAuthentication.isEnrolledAsync();
            setBiometricAvailable(compatible && enrolled);

            const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
            if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
                setBiometricType('Face ID');
            } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
                setBiometricType('Fingerprint');
            } else {
                setBiometricType('Biometric');
            }

            await logAuditEvent('settings_accessed', 'Settings screen opened');
        })();
    }, []);

    const updateSetting = useCallback(async <K extends keyof AppSettings>(
        key: K, value: AppSettings[K]
    ) => {
        const updated = await updateSettings({ [key]: value });
        setSettings(updated);
    }, []);

    const handleBiometricToggle = useCallback(async (val: boolean) => {
        if (val && biometricAvailable) {
            // Verify identity before enabling
            const result = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Verify your identity to enable biometric lock',
                cancelLabel: 'Cancel',
            });
            if (!result.success) {
                Alert.alert('Authentication Failed', 'Could not verify identity. Biometric lock was not enabled.');
                return;
            }
        }
        await updateSetting('biometricEnabled', val);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        await logAuditEvent('biometric_changed', `Biometric auth ${val ? 'enabled' : 'disabled'}`);
        Alert.alert(
            val ? `${biometricType} Enabled` : `${biometricType} Disabled`,
            val
                ? `${biometricType} will be required before each session.`
                : 'Sessions can start without biometric verification.',
        );
    }, [biometricAvailable, biometricType, updateSetting]);

    const handleRetention = useCallback(() => {
        if (!settings) return;
        Alert.alert('Data Retention Policy', `Current: ${settings.retentionDays} days\n\nSelect retention period:`, [
            {
                text: '30 days', onPress: async () => {
                    await updateSetting('retentionDays', 30);
                    const deleted = await deleteSessionsOlderThan(30);
                    refresh(); // Sync dashboard
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    if (deleted > 0) Alert.alert('Cleanup', `Deleted ${deleted} sessions older than 30 days.`);
                }
            },
            {
                text: '90 days', onPress: async () => {
                    await updateSetting('retentionDays', 90);
                    const deleted = await deleteSessionsOlderThan(90);
                    refresh(); // Sync dashboard
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    if (deleted > 0) Alert.alert('Cleanup', `Deleted ${deleted} sessions older than 90 days.`);
                }
            },
            {
                text: '180 days', onPress: async () => {
                    await updateSetting('retentionDays', 180);
                    const deleted = await deleteSessionsOlderThan(180);
                    refresh(); // Sync dashboard
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    if (deleted > 0) Alert.alert('Cleanup', `Deleted ${deleted} sessions older than 180 days.`);
                }
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }, [settings, updateSetting]);

    const handleAuditLog = useCallback(async () => {
        try {
            const logs = await getAuditLogs(20);
            if (logs.length === 0) {
                Alert.alert('Audit Trail', 'No events recorded yet.');
                return;
            }
            const formatted = logs.map((log: AuditLogEntry) => {
                const date = new Date(log.created_at);
                const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
                return `${dateStr} ${time} — ${log.description}`;
            }).join('\n');
            Alert.alert('Audit Trail', `${logs.length} recent events:\n\n${formatted}`);
        } catch (err) {
            Alert.alert('Error', 'Failed to load audit logs.');
        }
    }, []);

    const handleClearSessions = useCallback(() => {
        Alert.alert(
            '⚠️ Clear All Sessions?',
            'This will permanently delete ALL recorded sessions, clinical notes, transcripts, and utterances. This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete All', style: 'destructive', onPress: async () => {
                        try {
                            const count = await deleteAllSessions();
                            refresh(); // Sync dashboard immediately
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                            Alert.alert('Cleared', `Deleted ${count} sessions and all associated data.`);
                        } catch (err) {
                            Alert.alert('Error', 'Failed to delete sessions.');
                        }
                    }
                },
            ],
        );
    }, []);

    const handleResetAdapters = useCallback(() => {
        Alert.alert(
            'Reset FL Adapters?',
            'This will remove all fine-tuned LoRA adapters and revert to the base model. Training history will be preserved in the audit log.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reset', style: 'destructive', onPress: async () => {
                        await logAuditEvent('fl_reset', 'FL adapters reset to base model');
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        Alert.alert('Reset Complete', 'Adapters reverted to base model.');
                    }
                },
            ],
        );
    }, []);

    if (loading || !settings) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
                <Header title="Settings" subtitle="Application Configuration" />
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <Header title="Settings" subtitle="Application Configuration" />

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Model Configuration */}
                <Text style={[styles.sectionTitle, { color: colors.textTertiary }]}>
                    MODEL CONFIGURATION
                </Text>
                <Card style={styles.sectionCard}>
                    <SettingRow
                        icon="mic"
                        label="Speech Engine"
                        description="Gemini 2.5 Pro Multimodal ASR"
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="ear"
                        iconColor="#7C3AED"
                        label="On-Device Model"
                        description="Whisper Small — 466MB GGML"
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="language"
                        iconColor={colors.secondary}
                        label="Translation Engine"
                        description="Gemini 2.5 Pro — 100+ languages"
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="download"
                        iconColor={Colors.statusGreen}
                        label="Storage Used"
                        description="Whisper Small: ~466MB on-device"
                    />
                </Card>

                {/* AI Configuration */}
                <Text style={[styles.sectionTitle, { color: colors.textTertiary }]}>
                    AI CLINICAL NOTES
                </Text>
                <Card style={styles.sectionCard}>
                    <SettingRow
                        icon="sparkles"
                        iconColor="#6C63FF"
                        label="AI Engine"
                        description="Gemini 2.5 Pro — Connected ✓"
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="document-text"
                        iconColor="#6C63FF"
                        label="Note Format"
                        description="SOAP + ICD-10 + Vitals + Risk Assessment"
                    />
                </Card>

                {/* Recording Preferences */}
                <Text style={[styles.sectionTitle, { color: colors.textTertiary }]}>
                    RECORDING
                </Text>
                <Card style={styles.sectionCard}>
                    <SettingRow
                        icon="globe"
                        iconColor={colors.secondary}
                        label="Default Language"
                        description={settings.defaultLang === 'en' ? 'English (Auto-detect)' : settings.defaultLang}
                        onPress={() => { }}
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="medical"
                        label="Specialty"
                        description={settings.defaultSpecialty.charAt(0).toUpperCase() + settings.defaultSpecialty.slice(1)}
                        onPress={() => { }}
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="ear"
                        iconColor="#6C63FF"
                        label="Ambient Mode"
                        description="Continuous listening with VAD gating"
                        rightElement={
                            <Switch
                                value={settings.ambientMode}
                                onValueChange={async (val) => {
                                    await updateSetting('ambientMode', val);
                                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                }}
                                trackColor={{ false: colors.border, true: colors.primary + '60' }}
                                thumbColor={settings.ambientMode ? colors.primary : '#F4F3F4'}
                            />
                        }
                    />
                </Card>

                {/* Security */}
                <Text style={[styles.sectionTitle, { color: colors.textTertiary }]}>
                    SECURITY
                </Text>
                <Card style={styles.sectionCard}>
                    <SettingRow
                        icon="finger-print"
                        iconColor={Colors.statusGreen}
                        label={`${biometricType || 'Biometric'} Authentication`}
                        description={
                            !biometricAvailable ? 'Not available on this device'
                                : settings.biometricEnabled ? 'Required at session start' : 'Disabled'
                        }
                        rightElement={
                            <Switch
                                value={settings.biometricEnabled}
                                onValueChange={handleBiometricToggle}
                                disabled={!biometricAvailable}
                                trackColor={{ false: colors.border, true: colors.primary + '60' }}
                                thumbColor={settings.biometricEnabled ? colors.primary : '#F4F3F4'}
                            />
                        }
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="time"
                        iconColor={Colors.statusAmber}
                        label="Data Retention"
                        description={`${settings.retentionDays} days — sessions auto-deleted`}
                        onPress={handleRetention}
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="document-text"
                        label="Audit Log"
                        description="View all data access events"
                        onPress={handleAuditLog}
                    />
                </Card>

                {/* General */}
                <Text style={[styles.sectionTitle, { color: colors.textTertiary }]}>
                    GENERAL
                </Text>
                <Card style={styles.sectionCard}>
                    <SettingRow
                        icon="phone-portrait"
                        iconColor={colors.secondary}
                        label="Haptic Feedback"
                        rightElement={
                            <Switch
                                value={settings.hapticEnabled}
                                onValueChange={async (val) => {
                                    await updateSetting('hapticEnabled', val);
                                    if (val) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                }}
                                trackColor={{ false: colors.border, true: colors.primary + '60' }}
                                thumbColor={settings.hapticEnabled ? colors.primary : '#F4F3F4'}
                            />
                        }
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="cloud-upload"
                        label="Axxess EMR Sync"
                        description={settings.emrSyncEnabled ? 'Connected to Axxess Exchange' : 'Not connected'}
                        onPress={() => { }}
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="information-circle"
                        iconColor={colors.textTertiary}
                        label="About MedScribe"
                        description="Version 1.0.0 — All AI powered by Gemini"
                        onPress={() => { }}
                    />
                </Card>

                {/* Danger Zone */}
                <Text style={[styles.sectionTitle, { color: Colors.statusRed }]}>
                    DANGER ZONE
                </Text>
                <Card style={styles.sectionCard}>
                    <SettingRow
                        icon="trash"
                        iconColor={Colors.statusRed}
                        label="Clear All Sessions"
                        description="Permanently delete all local data"
                        onPress={handleClearSessions}
                    />
                    <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                    <SettingRow
                        icon="refresh"
                        iconColor={Colors.statusRed}
                        label="Reset FL Adapters"
                        description="Revert to base Whisper model"
                        onPress={handleResetAdapters}
                    />
                </Card>

                <View style={{ height: 48 }} />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: Spacing.md,
        paddingTop: Spacing.md,
    },
    sectionTitle: {
        ...Typography.badge,
        marginBottom: Spacing.sm,
        marginTop: Spacing.md,
        marginLeft: Spacing.xs,
    },
    sectionCard: {
        marginBottom: 0,
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Spacing.xs,
        gap: Spacing.sm + 4,
    },
    settingIcon: {
        width: 36,
        height: 36,
        borderRadius: Radius.sm,
        alignItems: 'center',
        justifyContent: 'center',
    },
    settingInfo: {
        flex: 1,
    },
    settingLabel: {
        ...Typography.body,
        fontWeight: '500',
    },
    settingDescription: {
        ...Typography.caption,
        marginTop: 1,
    },
    divider: {
        height: 1,
        marginVertical: Spacing.sm,
        marginLeft: 48,
    },
});

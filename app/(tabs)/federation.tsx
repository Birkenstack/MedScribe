/**
 * MedScribe — Federation Dashboard
 * Live FL round tracking, accuracy history chart,
 * round history timeline, and privacy receipt.
 * NOTE: FL runs as a LOCAL SIMULATION — real FL requires
 * a Flower/Firebase server for model aggregation.
 */
import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Share,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Header, Card, Badge, Button } from '@/components/ui';
import { Colors, Typography, Spacing, Radius, Shadows } from '@/constants/theme';
import { useThemeColors } from '@/constants/useThemeColors';
import {
    getMetrics,
    getCurrentRound,
    getRoundHistory,
    getAdapterInfo,
    generatePrivacyReceipt,
    startNewRound,
    getSignalCount,
    type FLRound,
    type FLMetrics,
    type AdapterInfo,
    type PrivacyReceipt,
} from '@/src/modules/fl/service';

const PHASE_LABELS: Record<string, string> = {
    waiting: 'Waiting for signals',
    training: 'Training adapter...',
    uploading: 'Uploading delta...',
    merging: 'Merging weights...',
    complete: 'Complete',
};

const PHASE_COLORS: Record<string, string> = {
    waiting: Colors.statusAmber,
    training: '#2563EB',
    uploading: '#7C3AED',
    merging: '#D97706',
    complete: Colors.statusGreen,
};

// Mini accuracy chart
function AccuracyChart({ rounds, colors: theme }: { rounds: FLRound[]; colors: any }) {
    const completed = rounds.filter((r) => r.status === 'complete').slice(0, 8).reverse();
    if (completed.length < 2) return null;

    const maxAcc = Math.max(...completed.map((r) => r.accuracy_after));
    const minAcc = Math.min(...completed.map((r) => r.accuracy_before)) - 2;
    const range = maxAcc - minAcc || 1;

    return (
        <>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Accuracy Trend</Text>
            <Card style={styles.chartCard}>
                <View style={styles.chartContainer}>
                    {/* Y-axis labels */}
                    <View style={styles.yAxis}>
                        <Text style={[styles.yLabel, { color: theme.textTertiary }]}>{maxAcc.toFixed(1)}%</Text>
                        <Text style={[styles.yLabel, { color: theme.textTertiary }]}>{((maxAcc + minAcc) / 2).toFixed(1)}%</Text>
                        <Text style={[styles.yLabel, { color: theme.textTertiary }]}>{minAcc.toFixed(1)}%</Text>
                    </View>
                    {/* Bars */}
                    <View style={styles.barsContainer}>
                        {completed.map((round) => {
                            const heightPct = ((round.accuracy_after - minAcc) / range) * 100;
                            const improved = round.accuracy_after > round.accuracy_before;
                            return (
                                <View key={round.round_id} style={styles.barGroup}>
                                    <View style={styles.barWrapper}>
                                        <View
                                            style={[
                                                styles.bar,
                                                {
                                                    height: `${Math.max(heightPct, 5)}%`,
                                                    backgroundColor: improved ? Colors.statusGreen : Colors.statusAmber,
                                                },
                                            ]}
                                        />
                                    </View>
                                    <Text style={[styles.barLabel, { color: theme.textTertiary }]}>R{round.round_id}</Text>
                                </View>
                            );
                        })}
                    </View>
                </View>
                <View style={styles.chartLegend}>
                    <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: Colors.statusGreen }]} />
                        <Text style={[styles.legendText, { color: theme.textTertiary }]}>Improved</Text>
                    </View>
                    <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: Colors.statusAmber }]} />
                        <Text style={[styles.legendText, { color: theme.textTertiary }]}>Unchanged</Text>
                    </View>
                </View>
            </Card>
        </>
    );
}

export default function FederationScreen() {
    const colors = useThemeColors();
    const [metrics, setMetrics] = useState<FLMetrics | null>(null);
    const [currentRound, setCurrentRound] = useState<FLRound | null>(null);
    const [rounds, setRounds] = useState<FLRound[]>([]);
    const [adapter, setAdapter] = useState<AdapterInfo | null>(null);
    const [training, setTraining] = useState(false);
    const [receipt, setReceipt] = useState<PrivacyReceipt | null>(null);
    const [loading, setLoading] = useState(true);

    const refreshData = useCallback(async () => {
        const [m, cr, rh, ai] = await Promise.all([
            getMetrics(),
            getCurrentRound(),
            getRoundHistory(),
            getAdapterInfo(),
        ]);
        setMetrics(m);
        setCurrentRound(cr);
        setRounds(rh);
        setAdapter(ai);
        setLoading(false);
    }, []);

    // Load data on mount
    useEffect(() => {
        refreshData();
    }, [refreshData]);

    // Auto-refresh every 2s during active training
    useEffect(() => {
        if (!training) return;
        const interval = setInterval(refreshData, 500);
        return () => clearInterval(interval);
    }, [training, refreshData]);

    const handleStartRound = useCallback(async () => {
        try {
            setTraining(true);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

            const round = await startNewRound();
            const newReceipt = await generatePrivacyReceipt(round);
            setReceipt(newReceipt);
            await refreshData();

            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (err: any) {
            Alert.alert('Training Failed', err.message || 'Failed to complete FL round.');
        } finally {
            setTraining(false);
        }
    }, [refreshData]);

    const handleShareReceipt = useCallback(async () => {
        if (!receipt) return;
        const text = [
            '═══════════════════════════════════════',
            'PROOF-OF-PRIVACY RECEIPT',
            `MedScribe FL Round ${receipt.round_id}`,
            '═══════════════════════════════════════',
            `Delta size: ${receipt.delta_size_kb} KB`,
            `Epsilon consumed: ${receipt.epsilon_consumed.toFixed(3)}`,
            `Sessions in batch: ${receipt.sessions_in_batch}`,
            `Noise multiplier: ${receipt.noise_multiplier}`,
            `Clipping norm: ${receipt.clipping_norm}`,
            '',
            'NOT TRANSMITTED:',
            ...receipt.items_not_transmitted.map((item) => `  ✗ ${item}`),
            '',
            `Timestamp: ${new Date(receipt.timestamp).toISOString()}`,
            `Hash: ${receipt.hash}`,
            '═══════════════════════════════════════',
        ].join('\n');
        await Share.share({ message: text, title: 'Privacy Receipt' });
    }, [receipt]);

    const privacyPct = metrics ? Math.max(0, 100 - (metrics.epsilon_budget_used / metrics.epsilon_budget_total) * 100) : 100;
    const sinceUpload = metrics?.last_upload_at ? formatTimeAgo(metrics.last_upload_at) : 'Never';

    if (loading || !metrics || !adapter) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
                <Header title="Federation" subtitle="Federated Learning Dashboard" />
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={[styles.loadingText, { color: colors.textTertiary }]}>Connecting to FL server...</Text>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <Header title="Federation" subtitle="Federated Learning Dashboard" />

            <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Current Round Status */}
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Current Round</Text>
                <Card accentColor={PHASE_COLORS[currentRound?.status || 'complete']} style={styles.card}>
                    <View style={styles.roundHeader}>
                        <View>
                            <Text style={[styles.roundLabel, { color: colors.textPrimary }]}>
                                Round {currentRound?.round_id || '--'}
                            </Text>
                            <Text style={[styles.roundSub, { color: colors.textTertiary }]}>
                                {currentRound ? PHASE_LABELS[currentRound.status] : 'No active round'}
                            </Text>
                        </View>
                        <Badge
                            label={currentRound?.status === 'complete' ? 'COMPLETE' : training ? 'TRAINING' : 'IDLE'}
                            variant={currentRound?.status === 'complete' ? 'success' : training ? 'info' : 'default'}
                        />
                    </View>

                    {/* Phase progress dots */}
                    <View style={styles.phaseRow}>
                        {['training', 'uploading', 'merging', 'complete'].map((phase, i) => {
                            const isActive = currentRound?.status === phase;
                            const isPast = currentRound
                                ? ['training', 'uploading', 'merging', 'complete'].indexOf(currentRound.status) > i
                                : true;
                            return (
                                <View key={phase} style={styles.phaseItem}>
                                    <View style={[
                                        styles.phaseDot,
                                        {
                                            backgroundColor: isPast || isActive
                                                ? PHASE_COLORS[phase]
                                                : colors.divider,
                                        },
                                    ]}>
                                        {isActive && training ? (
                                            <ActivityIndicator size={10} color="#FFFFFF" />
                                        ) : isPast ? (
                                            <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                                        ) : null}
                                    </View>
                                    <Text style={[styles.phaseLabel, { color: isActive ? colors.textPrimary : colors.textTertiary }]}>
                                        {phase.charAt(0).toUpperCase() + phase.slice(1)}
                                    </Text>
                                    {i < 3 && (
                                        <View style={[styles.phaseConnector, { backgroundColor: isPast ? PHASE_COLORS[phase] : colors.divider }]} />
                                    )}
                                </View>
                            );
                        })}
                    </View>

                    <View style={styles.roundStats}>
                        <View style={styles.roundStat}>
                            <Text style={[styles.roundStatValue, { color: colors.textPrimary }]}>
                                {currentRound?.devices_participating || 0}
                            </Text>
                            <Text style={[styles.roundStatLabel, { color: colors.textTertiary }]}>Devices</Text>
                        </View>
                        <View style={[styles.roundStatDivider, { backgroundColor: colors.divider }]} />
                        <View style={styles.roundStat}>
                            <Text style={[styles.roundStatValue, { color: colors.textPrimary }]}>
                                {currentRound?.sessions_contributed || 0}
                            </Text>
                            <Text style={[styles.roundStatLabel, { color: colors.textTertiary }]}>Sessions</Text>
                        </View>
                        <View style={[styles.roundStatDivider, { backgroundColor: colors.divider }]} />
                        <View style={styles.roundStat}>
                            <Text style={[styles.roundStatValue, { color: Colors.statusGreen }]}>
                                {metrics.model_accuracy.toFixed(1)}%
                            </Text>
                            <Text style={[styles.roundStatLabel, { color: colors.textTertiary }]}>Accuracy</Text>
                        </View>
                    </View>

                    {/* Start round button */}
                    <TouchableOpacity
                        style={[styles.trainButton, { backgroundColor: training ? colors.divider : colors.primary }]}
                        onPress={handleStartRound}
                        disabled={training}
                        activeOpacity={0.8}
                    >
                        {training ? (
                            <ActivityIndicator size={16} color="#FFFFFF" />
                        ) : (
                            <Ionicons name="flash" size={16} color="#FFFFFF" />
                        )}
                        <Text style={styles.trainButtonText}>
                            {training ? 'Training in progress...' : 'Start New FL Round'}
                        </Text>
                    </TouchableOpacity>
                </Card>

                {/* Accuracy Chart */}
                <AccuracyChart rounds={rounds} colors={colors} />

                {/* Adapter Info */}
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>LoRA Adapter</Text>
                <Card accentColor={colors.secondary} style={styles.card}>
                    <View style={styles.adapterGrid}>
                        <View style={styles.adapterItem}>
                            <Text style={[styles.adapterValue, { color: colors.secondary }]}>{adapter.version}</Text>
                            <Text style={[styles.adapterLabel, { color: colors.textTertiary }]}>Version</Text>
                        </View>
                        <View style={styles.adapterItem}>
                            <Text style={[styles.adapterValue, { color: colors.textPrimary }]}>r{adapter.rank}</Text>
                            <Text style={[styles.adapterLabel, { color: colors.textTertiary }]}>Rank</Text>
                        </View>
                        <View style={styles.adapterItem}>
                            <Text style={[styles.adapterValue, { color: colors.textPrimary }]}>{(adapter.trainable_params / 1000).toFixed(0)}K</Text>
                            <Text style={[styles.adapterLabel, { color: colors.textTertiary }]}>Params</Text>
                        </View>
                        <View style={styles.adapterItem}>
                            <Text style={[styles.adapterValue, { color: Colors.statusGreen }]}>{adapter.compression_ratio}%</Text>
                            <Text style={[styles.adapterLabel, { color: colors.textTertiary }]}>Compressed</Text>
                        </View>
                    </View>
                    <View style={[styles.adapterModules, { backgroundColor: colors.surfaceElevated }]}>
                        <Text style={[styles.adapterModulesLabel, { color: colors.textTertiary }]}>Target modules:</Text>
                        <View style={styles.moduleChips}>
                            {adapter.target_modules.map((mod) => (
                                <View key={mod} style={[styles.moduleChip, { backgroundColor: colors.secondary + '15' }]}>
                                    <Text style={[styles.moduleChipText, { color: colors.secondary }]}>{mod}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                </Card>

                {/* Contribution & Privacy */}
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Your Contribution</Text>
                <Card style={styles.card}>
                    <View style={styles.contributionRow}>
                        <Ionicons name="cellular-outline" size={20} color={colors.secondary} />
                        <View style={styles.contributionInfo}>
                            <Text style={[styles.contributionLabel, { color: colors.textPrimary }]}>Sessions contributed</Text>
                            <Text style={[styles.contributionValue, { color: colors.textSecondary }]}>
                                {metrics.total_sessions_contributed} sessions across {metrics.total_rounds_participated} rounds
                            </Text>
                        </View>
                    </View>
                    <View style={[styles.contributionDivider, { backgroundColor: colors.divider }]} />
                    <View style={styles.contributionRow}>
                        <Ionicons name="shield-checkmark-outline" size={20} color={Colors.statusGreen} />
                        <View style={styles.contributionInfo}>
                            <Text style={[styles.contributionLabel, { color: colors.textPrimary }]}>Privacy budget remaining</Text>
                            <View style={styles.budgetBar}>
                                <View style={[styles.budgetFill, {
                                    backgroundColor: privacyPct > 50 ? Colors.statusGreen : privacyPct > 25 ? Colors.statusAmber : Colors.statusRed,
                                    width: `${privacyPct}%`,
                                }]} />
                            </View>
                            <Text style={[styles.contributionValue, { color: colors.textTertiary }]}>
                                Epsilon used: {metrics.epsilon_budget_used.toFixed(1)} / {metrics.epsilon_budget_total.toFixed(1)}
                            </Text>
                        </View>
                    </View>
                    <View style={[styles.contributionDivider, { backgroundColor: colors.divider }]} />
                    <View style={styles.contributionRow}>
                        <Ionicons name="trending-up-outline" size={20} color={colors.primary} />
                        <View style={styles.contributionInfo}>
                            <Text style={[styles.contributionLabel, { color: colors.textPrimary }]}>WER improvement</Text>
                            <Text style={[styles.contributionValue, { color: Colors.statusGreen }]}>
                                ↓ {metrics.wer_improvement.toFixed(1)}% Word Error Rate reduction
                            </Text>
                        </View>
                    </View>
                    <View style={[styles.contributionDivider, { backgroundColor: colors.divider }]} />
                    <View style={styles.contributionRow}>
                        <Ionicons name="swap-vertical-outline" size={20} color={colors.primary} />
                        <View style={styles.contributionInfo}>
                            <Text style={[styles.contributionLabel, { color: colors.textPrimary }]}>Last delta uploaded</Text>
                            <Text style={[styles.contributionValue, { color: colors.textSecondary }]}>{sinceUpload}</Text>
                        </View>
                    </View>
                </Card>

                {/* Specialty Cluster */}
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Specialty Cluster</Text>
                <Card accentColor={colors.secondary} style={styles.card}>
                    <View style={styles.clusterRow}>
                        <View>
                            <Text style={[styles.clusterName, { color: colors.textPrimary }]}>{metrics.specialty_cluster}</Text>
                            <Text style={[styles.clusterSub, { color: colors.textTertiary }]}>
                                Auto-assigned based on recent ICD code distribution
                            </Text>
                        </View>
                        <Badge label="ACTIVE" variant="info" />
                    </View>
                </Card>

                {/* Privacy Receipt */}
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Proof-of-Privacy Receipt</Text>
                <Card style={styles.card}>
                    {receipt ? (
                        <View>
                            <View style={styles.receiptRow}>
                                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Round</Text>
                                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{receipt.round_id}</Text>
                            </View>
                            <View style={styles.receiptRow}>
                                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Delta size</Text>
                                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{receipt.delta_size_kb} KB</Text>
                            </View>
                            <View style={styles.receiptRow}>
                                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Epsilon consumed</Text>
                                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{receipt.epsilon_consumed.toFixed(3)}</Text>
                            </View>
                            <View style={styles.receiptRow}>
                                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Sessions in batch</Text>
                                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{receipt.sessions_in_batch}</Text>
                            </View>
                            <View style={styles.receiptRow}>
                                <Text style={[styles.receiptLabel, { color: colors.textSecondary }]}>Noise multiplier</Text>
                                <Text style={[styles.receiptValue, { color: colors.textPrimary }]}>{receipt.noise_multiplier}</Text>
                            </View>

                            <View style={[styles.receiptHash, { backgroundColor: colors.surfaceElevated }]}>
                                <Ionicons name="finger-print" size={14} color={colors.textTertiary} />
                                <Text style={[styles.receiptHashText, { color: colors.textTertiary }]} numberOfLines={1}>
                                    {receipt.hash}
                                </Text>
                            </View>

                            <View style={[styles.receiptNotice, { backgroundColor: Colors.statusGreen + '10' }]}>
                                <Ionicons name="lock-closed" size={16} color={Colors.statusGreen} />
                                <Text style={[styles.receiptNoticeText, { color: Colors.statusGreen }]}>
                                    NOT transmitted: audio, clinical notes, patient demographics, PHI
                                </Text>
                            </View>

                            <Button
                                title="Share Privacy Receipt"
                                onPress={handleShareReceipt}
                                variant="outline"
                                size="sm"
                                icon={<Ionicons name="share-outline" size={16} color={colors.primary} />}
                                style={{ marginTop: Spacing.sm }}
                            />
                        </View>
                    ) : (
                        <View style={styles.noReceipt}>
                            <Ionicons name="document-lock-outline" size={32} color={colors.textTertiary} />
                            <Text style={[styles.noReceiptText, { color: colors.textTertiary }]}>
                                Complete a training round to generate a privacy receipt.
                            </Text>
                        </View>
                    )}
                </Card>

                {/* Round History */}
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Round History</Text>
                {rounds.slice(0, 6).map((round) => (
                    <Card key={round.round_id} style={styles.historyCard}>
                        <View style={styles.historyHeader}>
                            <View>
                                <Text style={[styles.historyRound, { color: colors.textPrimary }]}>Round {round.round_id}</Text>
                                <Text style={[styles.historyDate, { color: colors.textTertiary }]}>
                                    {new Date(round.started_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                </Text>
                            </View>
                            <Badge
                                label={round.status.toUpperCase()}
                                variant={round.status === 'complete' ? 'success' : 'info'}
                            />
                        </View>
                        <View style={styles.historyStats}>
                            <View style={styles.historyStat}>
                                <Ionicons name="phone-portrait-outline" size={12} color={colors.textTertiary} />
                                <Text style={[styles.historyStatText, { color: colors.textSecondary }]}>
                                    {round.devices_participating} devices
                                </Text>
                            </View>
                            <View style={styles.historyStat}>
                                <Ionicons name="pulse-outline" size={12} color={colors.textTertiary} />
                                <Text style={[styles.historyStatText, { color: colors.textSecondary }]}>
                                    {round.accuracy_after.toFixed(1)}% acc
                                </Text>
                            </View>
                            <View style={styles.historyStat}>
                                <Ionicons name="cloud-upload-outline" size={12} color={colors.textTertiary} />
                                <Text style={[styles.historyStatText, { color: colors.textSecondary }]}>
                                    {round.delta_size_kb} KB
                                </Text>
                            </View>
                        </View>
                    </Card>
                ))}

                <View style={{ height: 48 }} />
            </ScrollView>
        </View>
    );
}

function formatTimeAgo(ts: number): string {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    scrollView: { flex: 1 },
    scrollContent: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md },
    sectionTitle: { ...Typography.h3, marginBottom: Spacing.sm, marginTop: Spacing.md },
    card: { marginBottom: Spacing.sm },
    // Round
    roundHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.md },
    roundLabel: { ...Typography.h2 },
    roundSub: { ...Typography.caption, marginTop: 2 },
    phaseRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.md, paddingHorizontal: Spacing.xs },
    phaseItem: { alignItems: 'center', flex: 1, position: 'relative' },
    phaseDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    phaseLabel: { ...Typography.caption, fontSize: 9, marginTop: 4 },
    phaseConnector: { position: 'absolute', top: 10, left: '60%', right: '-40%', height: 2 },
    roundStats: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginBottom: Spacing.md },
    roundStat: { alignItems: 'center', flex: 1 },
    roundStatValue: { fontSize: 24, fontWeight: '700' },
    roundStatLabel: { ...Typography.caption, marginTop: 2 },
    roundStatDivider: { width: 1, height: 32 },
    trainButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm + 2, borderRadius: Radius.md, ...Shadows.elevated },
    trainButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    // Chart
    chartCard: { marginBottom: Spacing.sm },
    chartContainer: { flexDirection: 'row', height: 120, gap: Spacing.sm },
    yAxis: { justifyContent: 'space-between', width: 40 },
    yLabel: { ...Typography.caption, fontSize: 9, textAlign: 'right' },
    barsContainer: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
    barGroup: { flex: 1, alignItems: 'center' },
    barWrapper: { height: 100, width: '100%', justifyContent: 'flex-end' },
    bar: { borderRadius: 3, width: '100%', minHeight: 4 },
    barLabel: { ...Typography.caption, fontSize: 9, marginTop: 4 },
    chartLegend: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendText: { ...Typography.caption, fontSize: 10 },
    // Adapter
    adapterGrid: { flexDirection: 'row', justifyContent: 'space-between' },
    adapterItem: { alignItems: 'center', flex: 1 },
    adapterValue: { fontSize: 18, fontWeight: '700' },
    adapterLabel: { ...Typography.caption, marginTop: 2 },
    adapterModules: { marginTop: Spacing.sm, padding: Spacing.sm, borderRadius: Radius.sm },
    adapterModulesLabel: { ...Typography.caption, marginBottom: 6 },
    moduleChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    moduleChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill },
    moduleChipText: { ...Typography.caption, fontSize: 10, fontWeight: '600', fontFamily: 'SpaceMono' },
    // Contribution
    contributionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm + 4, paddingVertical: Spacing.xs },
    contributionInfo: { flex: 1 },
    contributionLabel: { ...Typography.body, fontWeight: '600' },
    contributionValue: { ...Typography.caption, marginTop: 2 },
    contributionDivider: { height: 1, marginVertical: Spacing.sm },
    budgetBar: { height: 6, borderRadius: 3, backgroundColor: '#E9ECEF', marginTop: Spacing.sm, marginBottom: Spacing.xs },
    budgetFill: { height: 6, borderRadius: 3 },
    // Cluster
    clusterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    clusterName: { ...Typography.h3 },
    clusterSub: { ...Typography.caption, marginTop: 4, maxWidth: '80%' },
    // Receipt
    receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.xs },
    receiptLabel: { ...Typography.body },
    receiptValue: { ...Typography.body, fontWeight: '700' },
    receiptHash: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderRadius: Radius.sm, marginTop: Spacing.sm },
    receiptHashText: { ...Typography.caption, fontSize: 9, fontFamily: 'SpaceMono', flex: 1 },
    receiptNotice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm + 4, borderRadius: Radius.sm, marginTop: Spacing.sm },
    receiptNoticeText: { ...Typography.caption, fontWeight: '600', flex: 1 },
    noReceipt: { alignItems: 'center', paddingVertical: Spacing.lg, gap: Spacing.sm },
    noReceiptText: { ...Typography.body, textAlign: 'center' },
    // History
    historyCard: { marginBottom: Spacing.xs },
    historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    historyRound: { ...Typography.body, fontWeight: '600' },
    historyDate: { ...Typography.caption },
    historyStats: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
    historyStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    historyStatText: { ...Typography.caption },
    loadingText: { ...Typography.body, marginTop: Spacing.md, textAlign: 'center' as const },
});

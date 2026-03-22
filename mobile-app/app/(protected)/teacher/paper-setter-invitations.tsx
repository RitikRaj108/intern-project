/**
 * Paper Setter / Checker Notices Screen
 * 
 * Shows Paper Setter and Paper Checker notices sent to the teacher.
 * Teachers can accept notices if they have bank details on file.
 * 
 * Uses the /notices endpoint filtered by PAPER_SETTER and PAPER_CHECKER types.
 */

import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Alert,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../../src/api/client';
import {
    getMyBankDetails,
    acceptPaperSetterNotice,
} from '../../../src/services/paper-setter.service';

interface PaperSetterNotice {
    id: string;
    title: string;
    content: string;
    type: 'PAPER_SETTER' | 'PAPER_CHECKER';
    subject?: string;
    venue?: string;
    event_time?: string;
    event_date?: string;
    file_url?: string;
    file_name?: string;
    published_at: string;
    created_at: string;
    creator?: {
        id: string;
        name: string;
    };
    acceptance_status?: 'PENDING' | 'ACCEPTED';
}

/**
 * Type label mapping
 */
const TYPE_STYLES: Record<string, { label: string; color: string; bg: string; icon: string }> = {
    PAPER_SETTER: { label: 'Paper Setter', color: '#15803d', bg: '#dcfce7', icon: '📝' },
    PAPER_CHECKER: { label: 'Paper Checker', color: '#b45309', bg: '#fef3c7', icon: '✅' },
};

export default function PaperSetterInvitationsScreen() {
    const [hasBankDetails, setHasBankDetails] = useState<boolean>(false);
    const [acceptingId, setAcceptingId] = useState<string | null>(null);
    const queryClient = useQueryClient();

    // Check bank details on mount
    useEffect(() => {
        const checkBankDetails = async () => {
            const result = await getMyBankDetails();
            if (result.success) {
                setHasBankDetails(!!result.bankDetails);
            }
        };
        checkBankDetails();
    }, []);

    // Fetch notices and filter to PAPER_SETTER / PAPER_CHECKER only
    const {
        data: notices,
        isLoading,
        error,
        refetch,
        isRefetching,
    } = useQuery<PaperSetterNotice[]>({
        queryKey: ['paper-setter-notices'],
        queryFn: async () => {
            const response = await apiClient.get('/notices');
            // Filter to only Paper Setter and Paper Checker notices
            return (response.data as any[]).filter(
                (n) => n.type === 'PAPER_SETTER' || n.type === 'PAPER_CHECKER'
            );
        },
    });

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    };

    /**
     * Handle accepting a notice
     */
    const handleAccept = async (notice: PaperSetterNotice) => {
        if (!hasBankDetails) {
            Alert.alert(
                'Bank Details Required',
                'You must add your bank details before accepting. This is required for payment processing.',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Add Bank Details',
                        onPress: () => router.push('/(protected)/teacher/bank-details' as any),
                    },
                ]
            );
            return;
        }

        Alert.alert(
            'Accept Notice',
            `Are you sure you want to accept this ${TYPE_STYLES[notice.type]?.label || notice.type} notice${notice.subject ? ` for ${notice.subject}` : ''}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Accept',
                    onPress: async () => {
                        setAcceptingId(notice.id);
                        const result = await acceptPaperSetterNotice(notice.id);
                        setAcceptingId(null);

                        if (result.success) {
                            Alert.alert(
                                'Notice Accepted',
                                'You have successfully accepted the notice. The admin has been notified.',
                                [{ text: 'OK' }]
                            );
                            refetch();
                            queryClient.invalidateQueries({ queryKey: ['notices'] });
                        } else {
                            const isBankDetailsError = result.error?.toLowerCase().includes('bank details');

                            Alert.alert(
                                isBankDetailsError ? 'Bank Details Required' : 'Error',
                                result.error || 'Failed to accept notice. Please try again.',
                                [
                                    { text: 'OK' },
                                    ...(isBankDetailsError ? [{
                                        text: 'Add Bank Details',
                                        onPress: () => router.push('/(protected)/teacher/bank-details' as any),
                                    }] : [])
                                ]
                            );
                        }
                    },
                },
            ]
        );
    };

    if (isLoading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#1e3a5f" />
                <Text style={styles.loadingText}>Loading notices...</Text>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.errorContainer}>
                <Ionicons name="warning-outline" size={48} color="#ef4444" />
                <Text style={styles.errorTitle}>Failed to Load</Text>
                <Text style={styles.errorText}>Could not load paper setter notices.</Text>
                <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
                    <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const pendingNotices = notices?.filter(n => n.acceptance_status !== 'ACCEPTED') || [];
    const acceptedNotices = notices?.filter(n => n.acceptance_status === 'ACCEPTED') || [];

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl
                    refreshing={isRefetching}
                    onRefresh={refetch}
                    colors={['#1e3a5f']}
                    tintColor="#1e3a5f"
                />
            }
        >
            {/* Bank Details Warning */}
            {!hasBankDetails && (
                <TouchableOpacity
                    style={styles.warningCard}
                    onPress={() => router.push('/(protected)/teacher/bank-details' as any)}
                >
                    <View style={styles.warningIcon}>
                        <Ionicons name="alert-circle" size={24} color="#f59e0b" />
                    </View>
                    <View style={styles.warningContent}>
                        <Text style={styles.warningTitle}>Bank Details Required</Text>
                        <Text style={styles.warningText}>
                            Add your bank details to accept notices
                        </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={24} color="#9ca3af" />
                </TouchableOpacity>
            )}

            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Paper Setter / Checker Notices</Text>
                <Text style={styles.headerSubtitle}>
                    {(notices?.length || 0)} notice{(notices?.length || 0) !== 1 ? 's' : ''}
                    {pendingNotices.length > 0 ? ` · ${pendingNotices.length} pending` : ''}
                </Text>
            </View>

            {/* Empty State */}
            {(!notices || notices.length === 0) ? (
                <View style={styles.emptyContainer}>
                    <Ionicons name="mail-open-outline" size={64} color="#d1d5db" />
                    <Text style={styles.emptyTitle}>No Notices</Text>
                    <Text style={styles.emptyText}>
                        You don't have any paper setter or paper checker notices at the moment.
                    </Text>
                </View>
            ) : (
                <>
                    {/* Pending Notices */}
                    {pendingNotices.length > 0 && (
                        <>
                            <Text style={styles.sectionLabel}>Pending</Text>
                            {pendingNotices.map((notice) => {
                                const typeInfo = TYPE_STYLES[notice.type] || {
                                    label: notice.type, color: '#6b7280', bg: '#f3f4f6', icon: '📄',
                                };
                                const isAccepting = acceptingId === notice.id;

                                return (
                                    <View key={notice.id} style={styles.noticeCard}>
                                        <View style={styles.cardHeader}>
                                            <Text style={styles.cardIcon}>{typeInfo.icon}</Text>
                                            <View style={styles.cardTitleContainer}>
                                                <View style={[styles.typeBadge, { backgroundColor: typeInfo.bg }]}>
                                                    <Text style={[styles.typeText, { color: typeInfo.color }]}>
                                                        {typeInfo.label}
                                                    </Text>
                                                </View>
                                                <Text style={styles.cardTitle} numberOfLines={2}>{notice.title}</Text>
                                            </View>
                                        </View>

                                        {notice.subject && (
                                            <View style={styles.detailRow}>
                                                <Ionicons name="book-outline" size={16} color="#6b7280" />
                                                <Text style={styles.detailText}>Subject: {notice.subject}</Text>
                                            </View>
                                        )}

                                        <Text style={styles.noticeContent} numberOfLines={3}>{notice.content}</Text>

                                        <View style={styles.detailRow}>
                                            <Ionicons name="time-outline" size={14} color="#9ca3af" />
                                            <Text style={styles.dateText}>
                                                {formatDate(notice.published_at || notice.created_at)}
                                            </Text>
                                        </View>

                                        <TouchableOpacity
                                            style={[
                                                styles.acceptButton,
                                                !hasBankDetails && styles.acceptButtonDisabled,
                                            ]}
                                            onPress={() => handleAccept(notice)}
                                            disabled={isAccepting}
                                        >
                                            {isAccepting ? (
                                                <ActivityIndicator size="small" color="#ffffff" />
                                            ) : (
                                                <>
                                                    <Ionicons name="checkmark-circle" size={20} color="#ffffff" />
                                                    <Text style={styles.acceptButtonText}>Accept</Text>
                                                </>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                );
                            })}
                        </>
                    )}

                    {/* Accepted Notices */}
                    {acceptedNotices.length > 0 && (
                        <>
                            <Text style={styles.sectionLabel}>Accepted</Text>
                            {acceptedNotices.map((notice) => {
                                const typeInfo = TYPE_STYLES[notice.type] || {
                                    label: notice.type, color: '#6b7280', bg: '#f3f4f6', icon: '📄',
                                };

                                return (
                                    <View key={notice.id} style={[styles.noticeCard, styles.noticeCardAccepted]}>
                                        <View style={styles.cardHeader}>
                                            <Text style={styles.cardIcon}>{typeInfo.icon}</Text>
                                            <View style={styles.cardTitleContainer}>
                                                <View style={[styles.typeBadge, { backgroundColor: typeInfo.bg }]}>
                                                    <Text style={[styles.typeText, { color: typeInfo.color }]}>
                                                        {typeInfo.label}
                                                    </Text>
                                                </View>
                                                <Text style={styles.cardTitle} numberOfLines={2}>{notice.title}</Text>
                                            </View>
                                        </View>

                                        {notice.subject && (
                                            <View style={styles.detailRow}>
                                                <Ionicons name="book-outline" size={16} color="#6b7280" />
                                                <Text style={styles.detailText}>Subject: {notice.subject}</Text>
                                            </View>
                                        )}

                                        <Text style={styles.noticeContent} numberOfLines={3}>{notice.content}</Text>

                                        <View style={styles.acceptedBadge}>
                                            <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                                            <Text style={styles.acceptedText}>Accepted</Text>
                                        </View>
                                    </View>
                                );
                            })}
                        </>
                    )}
                </>
            )}

            <View style={{ height: 24 }} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f3f4f6',
    },
    content: {
        padding: 16,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 16,
        color: '#6b7280',
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
        padding: 24,
    },
    errorTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#1f2937',
        marginTop: 16,
    },
    errorText: {
        fontSize: 14,
        color: '#6b7280',
        marginTop: 8,
        textAlign: 'center',
    },
    retryButton: {
        marginTop: 16,
        paddingHorizontal: 24,
        paddingVertical: 12,
        backgroundColor: '#1e3a5f',
        borderRadius: 8,
    },
    retryText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '600',
    },
    warningCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef3c7',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#fcd34d',
    },
    warningIcon: {
        marginRight: 12,
    },
    warningContent: {
        flex: 1,
    },
    warningTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#92400e',
    },
    warningText: {
        fontSize: 12,
        color: '#b45309',
        marginTop: 2,
    },
    header: {
        marginBottom: 16,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#1f2937',
    },
    headerSubtitle: {
        fontSize: 14,
        color: '#6b7280',
        marginTop: 4,
    },
    sectionLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#6b7280',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 10,
        marginTop: 8,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: 48,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#374151',
        marginTop: 16,
    },
    emptyText: {
        fontSize: 14,
        color: '#6b7280',
        marginTop: 8,
        textAlign: 'center',
        paddingHorizontal: 24,
    },
    noticeCard: {
        backgroundColor: '#ffffff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    noticeCardAccepted: {
        opacity: 0.85,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 10,
    },
    cardIcon: {
        fontSize: 28,
        marginRight: 12,
        marginTop: 2,
    },
    cardTitleContainer: {
        flex: 1,
    },
    typeBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
        marginBottom: 6,
    },
    typeText: {
        fontSize: 11,
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: '#1f2937',
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
        gap: 6,
    },
    detailText: {
        fontSize: 13,
        color: '#374151',
        fontWeight: '500',
    },
    noticeContent: {
        fontSize: 13,
        color: '#6b7280',
        lineHeight: 18,
        marginBottom: 10,
    },
    dateText: {
        fontSize: 12,
        color: '#9ca3af',
    },
    acceptButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#10b981',
        borderRadius: 8,
        paddingVertical: 12,
        gap: 8,
        marginTop: 4,
    },
    acceptButtonDisabled: {
        backgroundColor: '#d1d5db',
    },
    acceptButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '600',
    },
    acceptedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#dcfce7',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 8,
        gap: 8,
        marginTop: 4,
    },
    acceptedText: {
        fontSize: 14,
        color: '#16a34a',
        fontWeight: '600',
    },
});

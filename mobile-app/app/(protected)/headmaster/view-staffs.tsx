/**
 * View Staffs Screen - Headmaster
 * 
 * Shows all faculty members at the headmaster's school.
 * Displays verification status (approved/rejected/pending).
 */

import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
    ActivityIndicator,
    RefreshControl,
    TextInput,
    Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../../src/api/client';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../src/contexts/AuthContext';

interface Staff {
    id: string;
    user: {
        id: string;
        name: string;
        role: string;
        profile_image_url?: string;
    };
    highest_qualification: string;
    years_of_experience: number;
    approval_status: 'PENDING' | 'APPROVED' | 'REJECTED';
    teaching_assignments: Array<{
        class_level: number;
        subject: string;
    }>;
}

interface StaffCardProps {
    staff: Staff;
    expanded: boolean;
    onToggle: () => void;
    onApprove: () => void;
    onReject: () => void;
    isUpdating: boolean;
}

function StaffCard({ staff, expanded, onToggle, onApprove, onReject, isUpdating }: StaffCardProps) {
    const getStatusColor = () => {
        switch (staff.approval_status) {
            case 'APPROVED': return '#22c55e';
            case 'REJECTED': return '#ef4444';
            default: return '#9ca3af';
        }
    };

    const getStatusIcon = () => {
        switch (staff.approval_status) {
            case 'APPROVED': return 'checkmark-circle';
            case 'REJECTED': return 'close-circle';
            default: return 'ellipse-outline';
        }
    };

    const getRoleDisplay = () => {
        switch (staff.user.role) {
            case 'HEADMASTER': return 'Headmaster';
            case 'TEACHER': return 'Teacher';
            default: return staff.user.role;
        }
    };

    // Group subjects by class
    const subjectsByClass = staff.teaching_assignments.reduce((acc, ta) => {
        if (!acc[ta.class_level]) acc[ta.class_level] = [];
        acc[ta.class_level].push(ta.subject);
        return acc;
    }, {} as Record<number, string[]>);

    return (
        <View style={styles.staffCard}>
            <TouchableOpacity style={styles.staffHeader} onPress={onToggle}>
                <View style={styles.avatarContainer}>
                    {staff.user.profile_image_url ? (
                        <Image
                            source={{ uri: staff.user.profile_image_url }}
                            style={styles.avatar}
                        />
                    ) : (
                        <View style={styles.avatarPlaceholder}>
                            <Text style={styles.avatarText}>
                                {staff.user.name.charAt(0).toUpperCase()}
                            </Text>
                        </View>
                    )}
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor() }]}>
                        <Ionicons name={getStatusIcon() as any} size={16} color="#ffffff" />
                    </View>
                </View>
                <View style={styles.staffInfo}>
                    <Text style={styles.staffName}>{staff.user.name}</Text>
                    <Text style={styles.staffRole}>{getRoleDisplay()}</Text>
                </View>
                <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color="#0d9488"
                />
            </TouchableOpacity>

            {expanded && (
                <View style={styles.expandedContent}>
                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Qualification:</Text>
                        <Text style={styles.detailValue}>{staff.highest_qualification}</Text>
                    </View>
                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Experience:</Text>
                        <Text style={styles.detailValue}>{staff.years_of_experience} years</Text>
                    </View>
                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Status:</Text>
                        <Text style={[styles.detailValue, { color: getStatusColor() }]}>
                            {staff.approval_status}
                        </Text>
                    </View>

                    {Object.entries(subjectsByClass).length > 0 && (
                        <View style={styles.classesSection}>
                            <Text style={styles.classesSectionTitle}>Teaching Classes:</Text>
                            {Object.entries(subjectsByClass).map(([classLevel, subjects]) => (
                                <View key={classLevel} style={styles.classRow}>
                                    <Text style={styles.classLabel}>Class {classLevel}:</Text>
                                    <Text style={styles.subjectsText}>{subjects.join(', ')}</Text>
                                </View>
                            ))}
                        </View>
                    )}

                    {/* Approve/Reject Buttons - Only for PENDING teachers (not self) */}
                    {staff.approval_status === 'PENDING' && staff.user.role === 'TEACHER' && (
                        <View style={styles.actionButtons}>
                            {isUpdating ? (
                                <ActivityIndicator size="small" color="#2c3e6b" />
                            ) : (
                                <>
                                    <TouchableOpacity
                                        style={styles.approveButton}
                                        onPress={onApprove}
                                    >
                                        <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                                        <Text style={styles.approveButtonText}>Approve</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.rejectButton}
                                        onPress={onReject}
                                    >
                                        <Ionicons name="close-circle" size={18} color="#ffffff" />
                                        <Text style={styles.rejectButtonText}>Reject</Text>
                                    </TouchableOpacity>
                                </>
                            )}
                        </View>
                    )}
                </View>
            )}
        </View>
    );
}

export default function ViewStaffsScreen() {
    const insets = useSafeAreaInsets();
    const queryClient = useQueryClient();
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [updatingFacultyId, setUpdatingFacultyId] = useState<string | null>(null);

    // Fetch all staff
    const { data: staffList, isLoading, refetch, isRefetching } = useQuery<Staff[]>({
        queryKey: ['school-staffs'],
        queryFn: async () => {
            const response = await apiClient.get('/form-6/school-staffs');
            return response.data;
        },
    });

    // Fetch school info
    const { data: profile } = useQuery({
        queryKey: ['faculty-profile'],
        queryFn: async () => {
            const response = await apiClient.get('/faculty/profile');
            return response.data;
        },
    });

    // Mutation to verify/reject faculty
    const verifyMutation = useMutation({
        mutationFn: async ({ facultyId, status }: { facultyId: string; status: 'APPROVED' | 'REJECTED' }) => {
            const response = await apiClient.patch(`/form-6/verify-faculty/${facultyId}`, { status });
            return response.data;
        },
        onSuccess: (_, variables) => {
            const statusText = variables.status === 'APPROVED' ? 'approved' : 'rejected';
            Alert.alert('Success', `Teacher has been ${statusText} successfully!`);
            queryClient.invalidateQueries({ queryKey: ['school-staffs'] });
            setUpdatingFacultyId(null);
        },
        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to update teacher status';
            Alert.alert('Error', Array.isArray(message) ? message[0] : message);
            setUpdatingFacultyId(null);
        },
    });

    const handleApprove = (staff: Staff) => {
        Alert.alert(
            'Approve Teacher',
            `Are you sure you want to approve ${staff.user.name}? They will be able to access all teacher features.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Approve',
                    style: 'default',
                    onPress: () => {
                        setUpdatingFacultyId(staff.id);
                        verifyMutation.mutate({ facultyId: staff.id, status: 'APPROVED' });
                    },
                },
            ]
        );
    };

    const handleReject = (staff: Staff) => {
        Alert.alert(
            'Reject Teacher',
            `Are you sure you want to reject ${staff.user.name}? They will need to submit their profile again.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reject',
                    style: 'destructive',
                    onPress: () => {
                        setUpdatingFacultyId(staff.id);
                        verifyMutation.mutate({ facultyId: staff.id, status: 'REJECTED' });
                    },
                },
            ]
        );
    };

    const schoolName = profile?.faculty?.school
        ? `${profile.faculty.school.registration_code} - ${profile.faculty.school.name}`
        : 'Your School';

    useFocusEffect(
        useCallback(() => {
            refetch();
        }, [refetch])
    );

    const { user: currentUser } = useAuth();

    // Filter staff by search query and exclude the current user
    const filteredStaff = staffList?.filter(staff =>
        staff.user.id !== currentUser?.id &&
        staff.user.name.toLowerCase().includes(searchQuery.toLowerCase())
    ) || [];

    if (isLoading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#2c3e6b" />
                <Text style={styles.loadingText}>Loading staff...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                >
                    <Ionicons name="arrow-back" size={24} color="#ffffff" />
                </TouchableOpacity>
                <View style={styles.headerContent}>
                    <Text style={styles.headerTitle}>View Staffs</Text>
                    <Text style={styles.headerSubtitle}>{schoolName}</Text>
                </View>
            </View>

            {/* Content */}
            <View style={styles.cardContainer}>
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl refreshing={isRefetching} onRefresh={refetch} />
                    }
                >
                    <Text style={styles.sectionTitle}>Find your colleagues</Text>

                    {/* Search Input */}
                    <View style={styles.searchContainer}>
                        <Ionicons name="search" size={20} color="#9ca3af" />
                        <TextInput
                            style={styles.searchInput}
                            placeholder="Search by name..."
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                    </View>

                    {filteredStaff.length > 0 ? (
                        filteredStaff.map((staff) => (
                            <StaffCard
                                key={staff.id}
                                staff={staff}
                                expanded={expandedId === staff.id}
                                onToggle={() => setExpandedId(expandedId === staff.id ? null : staff.id)}
                                onApprove={() => handleApprove(staff)}
                                onReject={() => handleReject(staff)}
                                isUpdating={updatingFacultyId === staff.id}
                            />
                        ))
                    ) : (
                        <View style={styles.emptyContainer}>
                            <Ionicons name="people-outline" size={48} color="#d1d5db" />
                            <Text style={styles.emptyText}>
                                {searchQuery ? 'No staff found matching your search' : 'No staff found'}
                            </Text>
                        </View>
                    )}
                </ScrollView>
            </View>
        </View>
    );
}

const NAVY = '#2c3e6b';

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f0f2f8',
    },
    header: {
        backgroundColor: NAVY,
        paddingHorizontal: 16,
        paddingBottom: 40,
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    backButton: {
        padding: 8,
        marginRight: 8,
    },
    headerContent: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 32,
        fontWeight: '700',
        color: '#ffffff',
        marginBottom: 4,
    },
    headerSubtitle: {
        fontSize: 14,
        color: 'rgba(255, 255, 255, 0.7)',
    },
    cardContainer: {
        flex: 1,
        backgroundColor: '#ffffff',
        marginTop: -24,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        overflow: 'hidden',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 32,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1a1a2e',
        marginBottom: 12,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#e8ecf4',
        borderRadius: 10,
        paddingHorizontal: 12,
        marginBottom: 16,
    },
    searchInput: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 8,
        fontSize: 15,
        color: '#1a1a2e',
    },
    staffCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#e8ecf4',
        overflow: 'hidden',
    },
    staffHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
    },
    avatarContainer: {
        position: 'relative',
        marginRight: 12,
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 10,
    },
    avatarPlaceholder: {
        width: 50,
        height: 50,
        borderRadius: 10,
        backgroundColor: '#e8ecf4',
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        fontSize: 20,
        fontWeight: '600',
        color: NAVY,
    },
    statusBadge: {
        position: 'absolute',
        bottom: -4,
        right: -4,
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#ffffff',
    },
    staffInfo: {
        flex: 1,
    },
    staffName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1a1a2e',
    },
    staffRole: {
        fontSize: 13,
        color: NAVY,
    },
    expandedContent: {
        padding: 16,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f0f2f8',
    },
    detailRow: {
        flexDirection: 'row',
        marginBottom: 8,
    },
    detailLabel: {
        fontSize: 13,
        color: '#6b7280',
        width: 100,
    },
    detailValue: {
        fontSize: 13,
        color: '#1a1a2e',
        fontWeight: '500',
        flex: 1,
    },
    classesSection: {
        marginTop: 8,
    },
    classesSectionTitle: {
        fontSize: 13,
        color: '#6b7280',
        marginBottom: 6,
    },
    classRow: {
        flexDirection: 'row',
        marginBottom: 4,
        paddingLeft: 8,
    },
    classLabel: {
        fontSize: 12,
        color: '#9ca3af',
        width: 70,
    },
    subjectsText: {
        fontSize: 12,
        color: '#1a1a2e',
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f0f2f8',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 16,
        color: '#6b7280',
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: 40,
    },
    emptyText: {
        fontSize: 14,
        color: '#9ca3af',
        marginTop: 12,
        textAlign: 'center',
    },
    // Approve/Reject button styles
    actionButtons: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 16,
        gap: 10,
    },
    approveButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#22c55e',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        gap: 6,
    },
    approveButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '600',
    },
    rejectButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ef4444',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        gap: 6,
    },
    rejectButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '600',
    },
});

/**
 * Headmaster/Principal Home Screen
 * 
 * Main dashboard showing:
 * - Profile card with school info
 * - Action cards: View Profile, View Colleagues, Important Notices, Question Paper, Form 6 Submit
 */

import React, { useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../../../src/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import apiClient from '../../../../src/api/client';
import { Ionicons } from '@expo/vector-icons';
import ProfileCompletionBlocker from '../../../../src/components/ProfileCompletionBlocker';

interface ActionCardProps {
    title: string;
    icon: React.ReactNode;
    onPress: () => void;
    disabled?: boolean;
}

function ActionCard({ title, icon, onPress, disabled = false }: ActionCardProps) {
    return (
        <TouchableOpacity
            style={[styles.actionCard, disabled && styles.actionCardDisabled]}
            onPress={onPress}
            disabled={disabled}
        >
            <View style={styles.actionIconContainer}>
                {icon}
            </View>
            <Text style={[styles.actionTitle, disabled && styles.actionTitleDisabled]}>{title}</Text>
        </TouchableOpacity>
    );
}

export default function HeadmasterHomeScreen() {
    const { user } = useAuth();
    const isCenterSuperintendent = user?.is_center_superintendent ?? false;

    // Fetch profile status
    const { data: profileStatus, isLoading: loadingProfile, refetch: refetchProfile } = useQuery({
        queryKey: ['profile-status'],
        queryFn: async () => {
            const response = await apiClient.get('/faculty/profile/status');
            return response.data;
        },
    });

    const hasCompletedProfile = profileStatus?.has_completed_profile || false;

    useFocusEffect(
        useCallback(() => {
            refetchProfile();
        }, [refetchProfile])
    );

    const handleViewProfile = () => {
        if (!hasCompletedProfile) {
            router.push('/(protected)/headmaster/complete-profile');
        } else {
            router.push('/(protected)/headmaster/view-profile');
        }
    };

    const handleViewColleagues = () => {
        router.push('/(protected)/headmaster/view-staffs');
    };

    const handleImportantNotices = () => {
        router.push('/(protected)/headmaster/notices');
    };

    const handleQuestionPaper = () => {
        router.push('/(protected)/headmaster/question-paper');
    };

    const handleForm6 = () => {
        router.push('/(protected)/headmaster/form-6');
    };

    const getRoleDisplay = () => {
        if (user?.role === 'HEADMASTER') return 'Principal / Headmaster';
        return user?.role || 'Headmaster';
    };

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            {/* Profile Card */}
            <View style={styles.profileCard}>
                <View style={styles.profileImageContainer}>
                    {user?.profile_image_url ? (
                        <Image
                            source={{ uri: user.profile_image_url }}
                            style={styles.profileImage}
                        />
                    ) : (
                        <View style={styles.profileImagePlaceholder}>
                            <Ionicons name="person" size={40} color="#9ca3af" />
                        </View>
                    )}
                </View>
                <View style={styles.profileInfo}>
                    <Text style={styles.profileName}>{user?.name || 'User'}</Text>
                    <View style={styles.emailRow}>
                        <Ionicons name="mail-outline" size={16} color="#ffffff" />
                        <Text style={styles.profileEmail} numberOfLines={1}>
                            {user?.email || 'No email'}
                        </Text>
                    </View>
                    <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>{getRoleDisplay()}</Text>
                    </View>
                </View>
            </View>

            {/* Action Cards Grid */}
            <View style={styles.actionsGrid}>
                <View style={styles.actionRow}>
                    <ActionCard
                        title="View Profile"
                        icon={<Ionicons name="person-circle-outline" size={40} color="#2c3e6b" />}
                        onPress={handleViewProfile}
                    />
                    <ActionCard
                        title="View Colleagues"
                        icon={<Ionicons name="people-outline" size={40} color="#2c3e6b" />}
                        onPress={handleViewColleagues}
                    />
                    <ActionCard
                        title="Important Notices"
                        icon={<Ionicons name="notifications-outline" size={40} color="#2c3e6b" />}
                        onPress={handleImportantNotices}
                    />
                </View>
                <View style={styles.actionRow}>
                    {isCenterSuperintendent && (
                        <ActionCard
                            title="Question Paper"
                            icon={<Ionicons name="document-text-outline" size={40} color="#2c3e6b" />}
                            onPress={handleQuestionPaper}
                        />
                    )}
                    <ActionCard
                        title="Form 6 Submit"
                        icon={<Ionicons name="clipboard-outline" size={40} color="#2c3e6b" />}
                        onPress={handleForm6}
                    />
                </View>
            </View>

            {/* Profile Completion Blocker */}
            <ProfileCompletionBlocker
                visible={!loadingProfile && !hasCompletedProfile}
                userName={user?.name}
                userRole={user?.role || 'HEADMASTER'}
            />
        </ScrollView>
    );
}

const NAVY = '#2c3e6b';

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f0f2f8',
    },
    content: {
        paddingBottom: 32,
    },
    profileCard: {
        backgroundColor: NAVY,
        paddingHorizontal: 20,
        paddingVertical: 24,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
    },
    profileImageContainer: {
        marginRight: 16,
    },
    profileImage: {
        width: 80,
        height: 80,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    profileImagePlaceholder: {
        width: 80,
        height: 80,
        borderRadius: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    profileInfo: {
        flex: 1,
    },
    profileName: {
        fontSize: 24,
        fontWeight: '700',
        color: '#ffffff',
        marginBottom: 4,
    },
    emailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
    },
    profileEmail: {
        fontSize: 14,
        color: 'rgba(255, 255, 255, 0.75)',
        flex: 1,
    },
    roleBadge: {
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    roleBadgeText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#ffffff',
    },
    actionsGrid: {
        padding: 16,
        gap: 12,
    },
    actionRow: {
        flexDirection: 'row',
        gap: 12,
    },
    actionCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 18,
        alignItems: 'center',
        shadowColor: NAVY,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
        elevation: 2,
    },
    actionCardDisabled: {
        opacity: 0.5,
    },
    actionIconContainer: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#e8ecf4',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
        overflow: 'hidden',
    },
    actionTitle: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1a1a2e',
        textAlign: 'center',
    },
    actionTitleDisabled: {
        color: '#9ca3af',
    },
    completeButtonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'center',
    },
});


/**
 * Pending Approval Screen
 * 
 * Shown to users who have registered but are not yet activated by admin.
 * Users can view their status and logout.
 * 
 * FEATURES:
 * - Shows pending status message
 * - Allows user to refresh status (check if activated)
 * - Allows logout
 */

import { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    Alert,
    Image,
    Platform,
    StatusBar,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import apiClient from '../src/api/client';
import { User } from '../src/types';
import { storeUserData } from '../src/utils/storage';

/** Dark navy color used in header and primary buttons */
const NAVY = '#2c3e6b';
const NAVY_LIGHT = '#3a5086';

export default function PendingApprovalScreen() {
    const { user, logout, refreshUser } = useAuth();
    const [isRefreshing, setIsRefreshing] = useState(false);

    /**
     * Check if user has been activated by admin.
     */
    const checkStatus = useCallback(async () => {
        setIsRefreshing(true);
        try {
            // Fetch latest user profile from server
            const response = await apiClient.get<User>('/auth/me');
            const updatedUser = response.data;

            // Update stored user data
            await storeUserData(updatedUser);

            // If user is now active, refresh context and redirect
            if (updatedUser.is_active) {
                if (refreshUser) {
                    await refreshUser();
                }
                Alert.alert(
                    'Account Activated!',
                    'Your account has been activated. You can now access the app.',
                    [
                        {
                            text: 'Continue',
                            onPress: () => {
                                // Redirect based on role
                                if (updatedUser.role === 'TEACHER') {
                                    router.replace('/(protected)/teacher/(tabs)/home');
                                } else if (updatedUser.role === 'HEADMASTER') {
                                    router.replace('/(protected)/headmaster');
                                } else if (updatedUser.role === 'CENTER_SUPERINTENDENT') {
                                    router.replace('/(protected)/center-superintendent');
                                } else if (updatedUser.role === 'SEBA_OFFICER') {
                                    router.replace('/(protected)/tasks');
                                }
                            },
                        },
                    ]
                );
            } else {
                Alert.alert(
                    'Still Pending',
                    'Your account is still pending admin approval. Please try again later.'
                );
            }
        } catch (error) {
            console.error('[PendingApproval] Error checking status:', error);
            Alert.alert('Error', 'Failed to check status. Please try again.');
        } finally {
            setIsRefreshing(false);
        }
    }, [refreshUser]);

    /**
     * Handle logout.
     */
    const handleLogout = () => {
        Alert.alert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Logout',
                    style: 'destructive',
                    onPress: async () => {
                        router.replace('/login');
                        await logout();
                    },
                },
            ]
        );
    };

    return (
        <View style={styles.outerContainer}>
            <StatusBar barStyle="light-content" backgroundColor={NAVY} />

            {/* Dark Navy Header */}
            <View style={styles.headerSection}>
                <View style={styles.headerContent}>
                    <View style={styles.logoContainer}>
                        <Image
                            source={require('../assets/nbse-logo.png')}
                            style={styles.headerLogo}
                            resizeMode="cover"
                        />
                    </View>
                    <View style={styles.headerTextContainer}>
                        <Text style={styles.headerTitle}>NBSE</Text>
                        <Text style={styles.headerTitle}>CONNECT</Text>
                    </View>
                </View>
            </View>

            {/* White Card Section */}
            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={checkStatus}
                        tintColor={NAVY}
                        colors={[NAVY]}
                    />
                }
            >
                <View style={styles.card}>
                    {/* Pending Icon */}
                    <View style={styles.iconContainer}>
                        <View style={styles.iconCircle}>
                            <Ionicons name="time-outline" size={48} color="#e9a23b" />
                        </View>
                    </View>

                    {/* Title */}
                    <Text style={styles.title}>Account Pending Approval</Text>

                    {/* Message */}
                    <Text style={styles.message}>
                        Thank you for registering, <Text style={styles.userName}>{user?.name || 'User'}</Text>!
                    </Text>

                    <Text style={styles.description}>
                        Your account is currently pending admin approval. Once approved, you will be able to
                        access all features and complete your profile.
                    </Text>

                    {/* User Info Card */}
                    <View style={styles.infoCard}>
                        <View style={styles.infoRow}>
                            <Text style={styles.infoLabel}>Email</Text>
                            <Text style={styles.infoValue}>{user?.email || 'N/A'}</Text>
                        </View>
                        <View style={styles.infoRow}>
                            <Text style={styles.infoLabel}>Phone</Text>
                            <Text style={styles.infoValue}>{user?.phone || 'N/A'}</Text>
                        </View>
                        <View style={styles.infoRow}>
                            <Text style={styles.infoLabel}>Role</Text>
                            <Text style={styles.infoValue}>{user?.role?.replace('_', ' ') || 'N/A'}</Text>
                        </View>
                        <View style={[styles.infoRow, styles.infoRowLast]}>
                            <Text style={styles.infoLabel}>Status</Text>
                            <View style={styles.statusBadge}>
                                <Ionicons name="ellipse" size={8} color="#e9a23b" />
                                <Text style={styles.statusText}>Pending</Text>
                            </View>
                        </View>
                    </View>

                    {/* Check Status Button */}
                    <TouchableOpacity
                        style={[styles.checkButton, isRefreshing && styles.buttonDisabled]}
                        onPress={checkStatus}
                        disabled={isRefreshing}
                    >
                        {isRefreshing ? (
                            <ActivityIndicator color="#ffffff" />
                        ) : (
                            <>
                                <Ionicons name="refresh" size={20} color="#ffffff" />
                                <Text style={styles.checkButtonText}>Check Status</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    {/* Logout Button */}
                    <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                        <Ionicons name="log-out-outline" size={20} color="#ef4444" />
                        <Text style={styles.logoutButtonText}>Logout</Text>
                    </TouchableOpacity>

                    {/* Help Text */}
                    <Text style={styles.helpText}>
                        Pull down to refresh or tap "Check Status" to see if your account has been approved.
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    outerContainer: {
        flex: 1,
        backgroundColor: NAVY,
    },

    /* ── Header ── */
    headerSection: {
        backgroundColor: NAVY,
        paddingTop: Platform.OS === 'ios' ? 60 : 40,
        paddingBottom: 50,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    logoContainer: {
        width: 70,
        height: 70,
        borderRadius: 35,
        overflow: 'hidden',
        backgroundColor: '#ffffff',
    },
    headerLogo: {
        width: 70,
        height: 70,
    },
    headerTextContainer: {
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 32,
        fontWeight: '800',
        color: '#ffffff',
        letterSpacing: 2,
        lineHeight: 38,
    },

    /* ── White Card ── */
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
    },
    card: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingHorizontal: 28,
        paddingTop: 36,
        paddingBottom: 40,
        alignItems: 'center',
    },

    /* ── Icon ── */
    iconContainer: {
        marginBottom: 20,
    },
    iconCircle: {
        width: 90,
        height: 90,
        borderRadius: 45,
        backgroundColor: '#fef3c7',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#fcd34d',
    },

    /* ── Text ── */
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#1a1a2e',
        textAlign: 'center',
        marginBottom: 12,
    },
    message: {
        fontSize: 16,
        color: '#6b7280',
        textAlign: 'center',
        marginBottom: 8,
    },
    userName: {
        color: NAVY,
        fontWeight: '700',
    },
    description: {
        fontSize: 14,
        color: '#9ca3af',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 24,
        paddingHorizontal: 8,
    },

    /* ── Info Card ── */
    infoCard: {
        backgroundColor: '#f9fafb',
        borderRadius: 16,
        padding: 16,
        width: '100%',
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#e5e7eb',
    },
    infoRowLast: {
        borderBottomWidth: 0,
    },
    infoLabel: {
        fontSize: 14,
        color: '#6b7280',
        fontWeight: '500',
    },
    infoValue: {
        fontSize: 14,
        color: '#1a1a2e',
        fontWeight: '600',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef3c7',
        paddingHorizontal: 14,
        paddingVertical: 5,
        borderRadius: 20,
        gap: 6,
    },
    statusText: {
        fontSize: 13,
        color: '#d97706',
        fontWeight: '600',
    },

    /* ── Buttons ── */
    checkButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: NAVY,
        paddingVertical: 16,
        borderRadius: 10,
        width: '100%',
        marginBottom: 12,
        gap: 8,
        minHeight: 54,
    },
    buttonDisabled: {
        backgroundColor: NAVY_LIGHT,
        opacity: 0.7,
    },
    checkButtonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '700',
    },
    logoutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
        borderWidth: 1.5,
        borderColor: '#ef4444',
        paddingVertical: 14,
        borderRadius: 10,
        width: '100%',
        marginBottom: 24,
        gap: 8,
    },
    logoutButtonText: {
        color: '#ef4444',
        fontSize: 16,
        fontWeight: '600',
    },

    /* ── Help ── */
    helpText: {
        fontSize: 12,
        color: '#9ca3af',
        textAlign: 'center',
        fontStyle: 'italic',
        lineHeight: 18,
    },
});

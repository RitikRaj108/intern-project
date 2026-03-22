/**
 * SEBA Officer Home Screen — Daily Attendance
 * 
 * Main screen for SEBA Officers to:
 * - Mark daily attendance via selfie capture
 * - View today's attendance status
 * - View recent attendance history
 */

import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Alert,
    Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useAuth } from '../../../../src/contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    markSEBAAttendance,
    getTodayAttendance,
    getAttendanceHistory,
    SEBAAttendanceRecord,
} from '../../../../src/services/seba-attendance.service';
import ProfileCompletionBlocker from '../../../../src/components/ProfileCompletionBlocker';
import apiClient from '../../../../src/api/client';

const NAVY = '#2c3e6b';

export default function SEBAOfficerHomeScreen() {
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const [isCapturing, setIsCapturing] = useState(false);

    // Check profile completion
    const { data: profileStatus, isLoading: loadingProfile, refetch: refetchProfile } = useQuery({
        queryKey: ['profile-status'],
        queryFn: async () => {
            const response = await apiClient.get('/faculty/profile/status');
            return response.data;
        },
    });

    const hasCompletedProfile = profileStatus?.has_completed_profile || false;

    // Today's attendance
    const {
        data: todayData,
        isLoading: loadingToday,
        refetch: refetchToday,
    } = useQuery({
        queryKey: ['seba-attendance-today'],
        queryFn: async () => {
            const result = await getTodayAttendance();
            return result;
        },
        enabled: hasCompletedProfile,
    });

    // Recent history
    const {
        data: historyData,
        isLoading: loadingHistory,
        refetch: refetchHistory,
    } = useQuery({
        queryKey: ['seba-attendance-history'],
        queryFn: async () => {
            const result = await getAttendanceHistory(7);
            return result;
        },
        enabled: hasCompletedProfile,
    });

    const [isRefreshing, setIsRefreshing] = useState(false);

    // Refresh on focus
    useFocusEffect(
        useCallback(() => {
            if (hasCompletedProfile) {
                refetchToday();
                refetchHistory();
            }
            refetchProfile();
        }, [hasCompletedProfile])
    );

    const onRefresh = async () => {
        setIsRefreshing(true);
        await Promise.all([refetchToday(), refetchHistory()]);
        setIsRefreshing(false);
    };

    const todayAttendance = todayData?.attendance;
    const isMarked = !!todayAttendance;
    const historyRecords = historyData?.records || [];

    /**
     * Capture selfie and mark attendance.
     */
    const handleMarkAttendance = async () => {
        if (isMarked) {
            Alert.alert('Already Marked', 'You have already marked attendance for today.');
            return;
        }

        setIsCapturing(true);

        try {
            // Request camera permission
            const cameraResult = await ImagePicker.requestCameraPermissionsAsync();
            if (!cameraResult.granted) {
                Alert.alert(
                    'Camera Permission Required',
                    'Please allow camera access to mark your attendance.',
                    [{ text: 'OK' }]
                );
                setIsCapturing(false);
                return;
            }

            // Request location permission
            const locationResult = await Location.requestForegroundPermissionsAsync();
            if (locationResult.status !== 'granted') {
                Alert.alert(
                    'Location Permission Required',
                    'Please allow location access for attendance verification.',
                    [{ text: 'OK' }]
                );
                setIsCapturing(false);
                return;
            }

            // Launch front camera for selfie
            const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                quality: 0.8,
                allowsEditing: false,
                cameraType: ImagePicker.CameraType.front,
            });

            if (result.canceled || !result.assets?.[0]) {
                setIsCapturing(false);
                return;
            }

            const imageUri = result.assets[0].uri;

            // Get GPS location
            const location = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.High,
            });

            // Upload attendance
            const uploadResult = await markSEBAAttendance(
                imageUri,
                location.coords.latitude,
                location.coords.longitude,
            );

            if (uploadResult.success) {
                Alert.alert(
                    '✅ Attendance Marked',
                    uploadResult.message || 'Your attendance has been recorded successfully.',
                    [{ text: 'OK' }]
                );
                // Refresh data
                queryClient.invalidateQueries({ queryKey: ['seba-attendance-today'] });
                queryClient.invalidateQueries({ queryKey: ['seba-attendance-history'] });
            } else {
                Alert.alert('Failed', uploadResult.error || 'Could not mark attendance. Please try again.');
            }
        } catch (error: any) {
            console.error('[SEBA Home] Attendance error:', error);
            Alert.alert('Error', 'An unexpected error occurred. Please try again.');
        } finally {
            setIsCapturing(false);
        }
    };

    /**
     * Format timestamp for display.
     */
    const formatTime = (dateString: string): string => {
        try {
            const date = new Date(dateString);
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '--:--';
        }
    };

    const formatDate = (dateString: string): string => {
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
        } catch {
            return dateString;
        }
    };

    const getTodayDateString = (): string => {
        return new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    };

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={onRefresh}
                        tintColor={NAVY}
                        colors={[NAVY]}
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* Welcome Card */}
                <View style={styles.welcomeCard}>
                    <View style={styles.welcomeRow}>
                        <View style={styles.welcomeAvatar}>
                            <Text style={styles.welcomeAvatarText}>
                                {user?.name?.charAt(0)?.toUpperCase() || 'O'}
                            </Text>
                        </View>
                        <View style={styles.welcomeInfo}>
                            <Text style={styles.welcomeName}>
                                Welcome, {user?.name || 'Officer'}!
                            </Text>
                            <Text style={styles.welcomeRole}>SEBA Officer</Text>
                        </View>
                    </View>
                    <Text style={styles.todayDate}>{getTodayDateString()}</Text>
                </View>

                {/* Today's Attendance Card */}
                <View style={styles.attendanceCard}>
                    <View style={styles.attendanceHeader}>
                        <Ionicons name="today-outline" size={22} color={NAVY} />
                        <Text style={styles.attendanceTitle}>Today's Attendance</Text>
                    </View>

                    {loadingToday ? (
                        <ActivityIndicator size="small" color={NAVY} style={{ marginVertical: 20 }} />
                    ) : isMarked ? (
                        <View style={styles.markedContainer}>
                            <View style={styles.markedBadge}>
                                <Ionicons name="checkmark-circle" size={28} color="#16a34a" />
                                <Text style={styles.markedText}>Attendance Marked</Text>
                            </View>
                            <Text style={styles.markedTime}>
                                Marked at {formatTime(todayAttendance!.timestamp)}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.notMarkedContainer}>
                            <View style={styles.notMarkedBadge}>
                                <Ionicons name="close-circle" size={28} color="#dc2626" />
                                <Text style={styles.notMarkedText}>Not Marked Yet</Text>
                            </View>
                            <Text style={styles.notMarkedHint}>
                                Tap the button below to capture your selfie
                            </Text>
                        </View>
                    )}
                </View>

                {/* Mark Attendance Button */}
                <TouchableOpacity
                    style={[
                        styles.captureButton,
                        isMarked && styles.captureButtonDisabled,
                        isCapturing && styles.captureButtonDisabled,
                    ]}
                    onPress={handleMarkAttendance}
                    disabled={isMarked || isCapturing}
                    activeOpacity={0.8}
                >
                    {isCapturing ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                        <>
                            <View style={styles.captureIconCircle}>
                                <Ionicons
                                    name={isMarked ? 'checkmark' : 'camera'}
                                    size={28}
                                    color={NAVY}
                                />
                            </View>
                            <View style={styles.captureTextContainer}>
                                <Text style={styles.captureButtonText}>
                                    {isMarked ? 'Attendance Marked ✓' : 'Mark Attendance'}
                                </Text>
                                <Text style={styles.captureButtonSubtext}>
                                    {isMarked ? 'You\'re all set for today' : 'Take a selfie to mark attendance'}
                                </Text>
                            </View>
                        </>
                    )}
                </TouchableOpacity>

                {/* Recent History */}
                <View style={styles.historySection}>
                    <Text style={styles.historyTitle}>Recent Attendance</Text>

                    {loadingHistory ? (
                        <ActivityIndicator size="small" color={NAVY} style={{ marginVertical: 20 }} />
                    ) : historyRecords.length === 0 ? (
                        <View style={styles.emptyHistory}>
                            <Ionicons name="calendar-outline" size={40} color="#9ca3af" />
                            <Text style={styles.emptyHistoryText}>No attendance records yet</Text>
                        </View>
                    ) : (
                        <View style={styles.historyList}>
                            {historyRecords.map((record: SEBAAttendanceRecord, index: number) => (
                                <View
                                    key={record.id || index}
                                    style={[
                                        styles.historyItem,
                                        index < historyRecords.length - 1 && styles.historyItemBorder,
                                    ]}
                                >
                                    <View style={styles.historyDot} />
                                    <View style={styles.historyInfo}>
                                        <Text style={styles.historyDate}>
                                            {formatDate(record.date || record.timestamp)}
                                        </Text>
                                        <Text style={styles.historyTime}>
                                            Marked at {formatTime(record.timestamp)}
                                        </Text>
                                    </View>
                                    <View style={styles.historyBadge}>
                                        <Ionicons name="checkmark-circle" size={18} color="#16a34a" />
                                        <Text style={styles.historyBadgeText}>Present</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    )}
                </View>

                {/* Info Card */}
                <View style={styles.infoCard}>
                    <Ionicons name="information-circle" size={20} color={NAVY} />
                    <Text style={styles.infoText}>
                        Your selfie and GPS location will be recorded for verification purposes.
                        Make sure you are at your designated location.
                    </Text>
                </View>
            </ScrollView>

            {/* Profile Completion Blocker */}
            <ProfileCompletionBlocker
                visible={!loadingProfile && !hasCompletedProfile}
                userName={user?.name}
                userRole="SEBA_OFFICER"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f0f2f8',
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 32,
    },

    // Welcome Card
    welcomeCard: {
        backgroundColor: NAVY,
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
        shadowColor: NAVY,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    welcomeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    welcomeAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    welcomeAvatarText: {
        fontSize: 20,
        fontWeight: '700',
        color: '#ffffff',
    },
    welcomeInfo: {
        marginLeft: 14,
        flex: 1,
    },
    welcomeName: {
        fontSize: 18,
        fontWeight: '600',
        color: '#ffffff',
    },
    welcomeRole: {
        fontSize: 13,
        color: 'rgba(255, 255, 255, 0.7)',
        marginTop: 2,
    },
    todayDate: {
        fontSize: 13,
        color: 'rgba(255, 255, 255, 0.6)',
    },

    // Attendance Card
    attendanceCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
        shadowColor: NAVY,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    attendanceHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    attendanceTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: NAVY,
    },
    markedContainer: {
        alignItems: 'center',
        paddingVertical: 8,
    },
    markedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f0fdf4',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 24,
        gap: 8,
        marginBottom: 8,
    },
    markedText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#16a34a',
    },
    markedTime: {
        fontSize: 13,
        color: '#6b7280',
    },
    notMarkedContainer: {
        alignItems: 'center',
        paddingVertical: 8,
    },
    notMarkedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef2f2',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 24,
        gap: 8,
        marginBottom: 8,
    },
    notMarkedText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#dc2626',
    },
    notMarkedHint: {
        fontSize: 13,
        color: '#6b7280',
    },

    // Capture Button
    captureButton: {
        backgroundColor: NAVY,
        borderRadius: 16,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 24,
        shadowColor: NAVY,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 5,
    },
    captureButtonDisabled: {
        opacity: 0.6,
    },
    captureIconCircle: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
    },
    captureTextContainer: {
        marginLeft: 16,
        flex: 1,
    },
    captureButtonText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#ffffff',
    },
    captureButtonSubtext: {
        fontSize: 13,
        color: 'rgba(255, 255, 255, 0.7)',
        marginTop: 2,
    },

    // History
    historySection: {
        marginBottom: 16,
    },
    historyTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: NAVY,
        marginBottom: 12,
    },
    historyList: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        overflow: 'hidden',
        shadowColor: NAVY,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    historyItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    historyItemBorder: {
        borderBottomWidth: 1,
        borderBottomColor: '#f0f2f8',
    },
    historyDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#16a34a',
        marginRight: 12,
    },
    historyInfo: {
        flex: 1,
    },
    historyDate: {
        fontSize: 14,
        fontWeight: '500',
        color: '#1a1a2e',
    },
    historyTime: {
        fontSize: 12,
        color: '#6b7280',
        marginTop: 2,
    },
    historyBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    historyBadgeText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#16a34a',
    },
    emptyHistory: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 32,
        alignItems: 'center',
        gap: 8,
    },
    emptyHistoryText: {
        fontSize: 14,
        color: '#6b7280',
    },

    // Info Card
    infoCard: {
        flexDirection: 'row',
        backgroundColor: '#e8eaf6',
        borderRadius: 12,
        padding: 14,
        gap: 10,
        alignItems: 'flex-start',
    },
    infoText: {
        flex: 1,
        fontSize: 12,
        color: NAVY,
        lineHeight: 18,
    },
});

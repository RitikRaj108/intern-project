/**
 * SEBA Officer Tabs Layout
 * 
 * Bottom tab navigation with:
 * - Home (Attendance)
 * - Profile
 */

import { Tabs } from 'expo-router';
import { View, StyleSheet, Platform, StatusBar, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function SEBAOfficerTabsLayout() {
    const insets = useSafeAreaInsets();

    return (
        <Tabs
            screenOptions={{
                headerStyle: {
                    backgroundColor: '#2c3e6b',
                    height: Platform.OS === 'android'
                        ? 56 + (StatusBar.currentHeight || insets.top)
                        : undefined,
                },
                headerTintColor: '#ffffff',
                headerTitleStyle: {
                    fontWeight: '600',
                },
                headerStatusBarHeight: Platform.OS === 'android'
                    ? (StatusBar.currentHeight || insets.top)
                    : undefined,
                tabBarStyle: {
                    backgroundColor: '#ffffff',
                    borderTopWidth: 1,
                    borderTopColor: '#e5e7eb',
                    paddingTop: 8,
                    paddingBottom: insets.bottom || 8,
                    height: 70 + (insets.bottom > 0 ? insets.bottom - 8 : 0),
                },
                tabBarActiveTintColor: '#2c3e6b',
                tabBarInactiveTintColor: '#9ca3af',
                tabBarLabelStyle: {
                    fontSize: 12,
                    fontWeight: '500',
                    marginTop: 4,
                },
            }}
        >
            <Tabs.Screen
                name="home"
                options={{
                    title: 'NBSE CONNECT',
                    headerLeft: () => (
                        <View style={styles.headerLeft}>
                            <View style={styles.logoContainer}>
                                <Image
                                    source={require('../../../../assets/nbse-logo.png')}
                                    style={styles.logo}
                                    resizeMode="cover"
                                />
                            </View>
                        </View>
                    ),
                    tabBarLabel: 'Home',
                    tabBarIcon: ({ color }) => (
                        <Ionicons name="grid-outline" size={24} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: 'Settings',
                    tabBarLabel: 'Profile',
                    tabBarIcon: ({ color }) => (
                        <Ionicons name="person-outline" size={24} color={color} />
                    ),
                }}
            />
        </Tabs>
    );
}

const styles = StyleSheet.create({
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: 16,
    },
    logoContainer: {
        width: 32,
        height: 32,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#ffffff',
    },
    logo: {
        width: 32,
        height: 32,
    },
});

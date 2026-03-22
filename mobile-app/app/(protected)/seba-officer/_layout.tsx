/**
 * SEBA Officer Routes Layout
 * 
 * Stack navigator wrapping tabs and sub-screens.
 */

import { Stack } from 'expo-router';

export default function SEBAOfficerLayout() {
    return (
        <Stack
            screenOptions={{
                headerStyle: {
                    backgroundColor: '#2c3e6b',
                },
                headerTintColor: '#ffffff',
                headerTitleStyle: {
                    fontWeight: '600',
                },
                contentStyle: { backgroundColor: '#f0f2f8' },
            }}
        >
            <Stack.Screen
                name="(tabs)"
                options={{
                    headerShown: false,
                }}
            />
            <Stack.Screen
                name="complete-profile"
                options={{
                    headerShown: false,
                }}
            />
        </Stack>
    );
}

/**
 * Login Screen
 * 
 * Email + Password + Phone login with device binding.
 * Device ID is automatically included in request.
 * 
 * SECURITY:
 * - All non-admin users can login
 * - Admin users are blocked (must use admin portal)
 * - Device binding enforced by backend
 * - Inactive users (not approved by admin) are blocked
 * - Clear error messages for all failure cases
 */

import { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Alert,
    ScrollView,
    StatusBar,
    Image,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { router } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';

/** Dark navy color used in header and primary buttons */
const NAVY = '#2c3e6b';
const NAVY_LIGHT = '#3a5086';

export default function LoginScreen() {
    const { login, isLoading, deviceId } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [phone, setPhone] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    /**
     * Validate email format.
     */
    const validateEmail = (value: string): boolean => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(value.trim());
    };

    /**
     * Validate phone number format.
     */
    const validatePhone = (value: string): boolean => {
        // Remove spaces and dashes for validation
        const cleaned = value.replace(/[\s-]/g, '');
        // Must be 10-15 digits, optionally starting with +
        const phoneRegex = /^\+?\d{10,15}$/;
        return phoneRegex.test(cleaned);
    };

    /**
     * Validate password.
     */
    const validatePassword = (value: string): boolean => {
        return value.length >= 8 && value.length <= 15;
    };

    /**
     * Handle login submission.
     */
    const handleLogin = async () => {
        // Clear previous error
        setError(null);

        // Validate email
        if (!email.trim()) {
            setError('Please enter your email address.');
            return;
        }

        if (!validateEmail(email)) {
            setError('Please enter a valid email address.');
            return;
        }

        // Validate password
        if (!password) {
            setError('Please enter your password.');
            return;
        }

        if (!validatePassword(password)) {
            setError('Password must be 8-15 characters long.');
            return;
        }

        // Validate phone
        if (!phone.trim()) {
            setError('Please enter your phone number.');
            return;
        }

        if (!validatePhone(phone)) {
            setError('Please enter a valid phone number (10-15 digits).');
            return;
        }

        // Check device ID is ready
        if (!deviceId) {
            setError('Device not ready. Please restart the app.');
            return;
        }

        setIsSubmitting(true);

        try {
            const result = await login({ email, password, phone });

            if (result.success) {
                // Navigate to protected area (layout will handle routing based on is_active)
                router.replace('/(protected)/tasks');
            } else {
                // Show error
                setError(result.error || 'Login failed. Please try again.');
            }
        } catch (err) {
            setError('An unexpected error occurred.');
        } finally {
            setIsSubmitting(false);
        }
    };

    /**
     * Show device ID info (for debugging).
     */
    const showDeviceInfo = () => {
        Alert.alert(
            'Device Information',
            `Device ID: ${deviceId || 'Loading...'}`,
            [{ text: 'OK' }]
        );
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={NAVY} />

            {/* Dark Navy Header */}
            <View style={styles.headerSection}>
                <View style={styles.headerContent}>
                    <View style={styles.logoContainer}>
                        <Image
                            source={require('../assets/nbse-logo.png')}
                            style={styles.logo}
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
            <KeyboardAvoidingView
                style={styles.cardWrapper}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.card}>
                        <Text style={styles.loginTitle}>Login</Text>

                        {/* Email ID Field */}
                        <View style={styles.inputGroup}>
                            <TextInput
                                style={styles.input}
                                placeholder="Email ID"
                                placeholderTextColor="#9ca3af"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoComplete="email"
                                value={email}
                                onChangeText={(text) => {
                                    setEmail(text);
                                }}
                                onFocus={() => setError(null)}
                                editable={!isSubmitting}
                            />
                            <View style={styles.inputLine} />
                        </View>

                        {/* Password Field */}
                        <View style={styles.inputGroup}>
                            <View style={styles.passwordRow}>
                                <TextInput
                                    style={[styles.input, styles.passwordInput]}
                                    placeholder="Password"
                                    placeholderTextColor="#9ca3af"
                                    secureTextEntry={!showPassword}
                                    autoCapitalize="none"
                                    autoComplete="password"
                                    value={password}
                                    onChangeText={(text) => {
                                        setPassword(text);
                                        setError(null);
                                    }}
                                    editable={!isSubmitting}
                                />
                                <TouchableOpacity
                                    style={styles.eyeButton}
                                    onPress={() => setShowPassword(!showPassword)}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                >
                                    <Text style={styles.eyeIcon}>
                                        {showPassword ? '👁' : '👁‍🗨'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <View style={styles.inputLine} />
                        </View>

                        {/* Forgot Password */}
                        <TouchableOpacity style={styles.forgotPasswordBtn} onPress={showDeviceInfo}>
                            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
                        </TouchableOpacity>

                        {/* Phone Number Field */}
                        <View style={styles.inputGroup}>
                            <TextInput
                                style={styles.input}
                                placeholder="Phone Number"
                                placeholderTextColor="#9ca3af"
                                keyboardType="phone-pad"
                                autoComplete="tel"
                                value={phone}
                                onChangeText={(text) => {
                                    setPhone(text);
                                    setError(null);
                                }}
                                editable={!isSubmitting}
                            />
                            <View style={styles.inputLine} />
                        </View>

                        {/* Error Message */}
                        {error && (
                            <View style={styles.errorContainer}>
                                <Text style={styles.errorText}>{error}</Text>
                            </View>
                        )}

                        {/* Buttons Row */}
                        <View style={styles.buttonsRow}>
                            <TouchableOpacity
                                style={styles.registerButton}
                                onPress={() => router.push({ pathname: '/register' as any })}
                            >
                                <Text style={styles.registerButtonText}>Register</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[
                                    styles.loginButton,
                                    (isSubmitting || isLoading) && styles.buttonDisabled,
                                ]}
                                onPress={handleLogin}
                                disabled={isSubmitting || isLoading}
                            >
                                {isSubmitting || isLoading ? (
                                    <ActivityIndicator color="#ffffff" />
                                ) : (
                                    <Text style={styles.loginButtonText}>Log In</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
            <Toast />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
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
    logo: {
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
    cardWrapper: {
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
        minHeight: '100%',
    },
    loginTitle: {
        fontSize: 28,
        fontWeight: '700',
        color: '#1a1a2e',
        marginBottom: 36,
    },

    /* ── Inputs ── */
    inputGroup: {
        marginBottom: 24,
    },
    input: {
        fontSize: 16,
        color: '#1a1a2e',
        paddingVertical: 12,
        paddingHorizontal: 4,
    },
    inputLine: {
        height: 1,
        backgroundColor: '#d1d5db',
    },
    passwordRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    passwordInput: {
        flex: 1,
    },
    eyeButton: {
        padding: 8,
    },
    eyeIcon: {
        fontSize: 20,
        opacity: 0.5,
    },

    /* ── Forgot Password ── */
    forgotPasswordBtn: {
        alignSelf: 'flex-end',
        marginBottom: 24,
        marginTop: -8,
    },
    forgotPasswordText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1a1a2e',
    },

    /* ── Error ── */
    errorContainer: {
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        borderRadius: 10,
        padding: 12,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.25)',
    },
    errorText: {
        color: '#dc2626',
        fontSize: 14,
        textAlign: 'center',
    },

    /* ── Buttons ── */
    buttonsRow: {
        flexDirection: 'row',
        gap: 16,
        marginTop: 8,
    },
    registerButton: {
        flex: 1,
        borderWidth: 1.5,
        borderColor: NAVY,
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 50,
    },
    registerButtonText: {
        color: NAVY,
        fontSize: 16,
        fontWeight: '600',
    },
    loginButton: {
        flex: 1,
        backgroundColor: NAVY,
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 50,
    },
    loginButtonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '600',
    },
    buttonDisabled: {
        backgroundColor: NAVY_LIGHT,
        opacity: 0.7,
    },
});

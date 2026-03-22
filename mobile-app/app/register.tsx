/**
 * Registration Screen
 * 
 * Multi-field registration form with:
 * - Profile image upload
 * - Gender selection (tabs)
 * - Full name, email, password
 * - Role dropdown
 * - Phone number
 * 
 * Uses react-hook-form with zod validation.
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
    ScrollView,
    Image,
    Alert,
    StatusBar,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    RegisterSchema,
    RegisterFormData,
    RegistrationRole,
    Gender,
} from '../src/lib/zod';
import { uploadProfileImage } from '../src/services/storage.service';
import apiClient from '../src/api/client';
import { X } from 'lucide-react-native';

/** Dark navy color used in header and primary buttons */
const NAVY = '#2c3e6b';
const NAVY_LIGHT = '#3a5086';

/**
 * Role options for dropdown
 */
const ROLE_OPTIONS: { label: string; value: RegistrationRole }[] = [
    { label: 'SEBA Officer', value: 'SEBA_OFFICER' },
    { label: 'Headmaster', value: 'HEADMASTER' },
    { label: 'Teacher', value: 'TEACHER' },
];

/**
 * Gender options for tabs
 */
const GENDER_OPTIONS: { label: string; value: Gender; icon: string }[] = [
    { label: 'Male', value: 'MALE', icon: '♂' },
    { label: 'Female', value: 'FEMALE', icon: '♀' },
];

export default function RegisterScreen() {
    // const [isSubmitting, setIsSubmitting] = useState(false);
    const [showRoleDropdown, setShowRoleDropdown] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const {
        control,
        handleSubmit,
        setValue,
        watch,
        formState: { errors, isSubmitting },
    } = useForm<RegisterFormData>({
        resolver: zodResolver(RegisterSchema),
        defaultValues: {
            profileImage: '',
            gender: 'MALE',
            fullName: '',
            email: '',
            password: '',
            confirmPassword: '',
            role: 'TEACHER',
            phone: '',
        },
    });

    const selectedGender = watch('gender');
    const selectedRole = watch('role');
    const profileImage = watch('profileImage');

    /**
     * Pick image from gallery
     */
    const pickImage = async () => {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permissionResult.granted) {
            Alert.alert('Permission Required', 'Please grant access to your photo library.');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled && result.assets[0]) {
            setValue('profileImage', result.assets[0].uri);
        }
    };

    /**
     * Handle form submission
     */
    const onSubmit = async (data: RegisterFormData) => {

        console.log('[Health] Checking backend connectivity...');

        // 👇 TEMPORARY TEST
        // const healthRes = await apiClient.get('/health');
        // console.log('[Health] Response:', healthRes.data);

        try {
            let profileImageUrl: string | undefined;

            // Upload profile image if selected
            if (data.profileImage) {
                console.log('[Register] Uploading profile image...');
                const uploadResult = await uploadProfileImage(data.profileImage);

                if (!uploadResult.success) {
                    Alert.alert('Upload Failed', uploadResult.error || 'Failed to upload profile image.');
                    return;
                }

                profileImageUrl = uploadResult.fileUrl;
                console.log('[Register] Image uploaded:', profileImageUrl);
            }

            // Prepare registration payload
            const payload = {
                name: data.fullName,
                email: data.email,
                password: data.password,
                phone: data.phone,
                role: data.role,
                gender: data.gender,
                profile_image_url: profileImageUrl,
            };

            console.log('[Register] Submitting registration...');

            // Call registration API
            await apiClient.post('/auth/register', payload);

            Alert.alert(
                'Registration Submitted',
                'Your registration has been submitted successfully. Please wait for admin approval.',
                [{ text: 'OK', onPress: () => router.replace('/login') }]
            );
        } catch (error: any) {
            console.log('[Register] Error:', error);

            // Extract error message
            let errorMessage = 'Failed to submit registration. Please try again.';

            if (error?.response?.data?.message) {
                const msg = error.response.data.message;
                errorMessage = Array.isArray(msg) ? msg[0] : msg;
            } else if (error?.message) {
                errorMessage = error.message;
            }

            Alert.alert('Registration Failed', errorMessage);
        } finally {
            // setIsSubmitting(false);
        }
    };

    /**
     * Get role label for display
     */
    const getRoleLabel = (value: RegistrationRole): string => {
        return ROLE_OPTIONS.find((opt) => opt.value === value)?.label || value;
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
                        {/* Title */}
                        <Text style={styles.title}>Create Account</Text>
                        <Text style={styles.subtitle}>
                            Make sure you have access to the entered Email ID / Phone Number.
                        </Text>

                        {/* Profile Image */}
                        <View style={styles.imageSection}>
                            <TouchableOpacity style={styles.imageContainer} onPress={pickImage}>
                                {profileImage ? (
                                    <Image source={{ uri: profileImage }} style={styles.profileImage} />
                                ) : (
                                    <View style={styles.imagePlaceholder}>
                                        <Text style={styles.imagePlaceholderText}>📷</Text>
                                        <Text style={styles.imagePlaceholderLabel}>IMG</Text>
                                    </View>
                                )}
                            </TouchableOpacity>

                            {profileImage && (
                                <TouchableOpacity
                                    style={styles.removeImageBtn}
                                    onPress={() => setValue('profileImage', '')}
                                >
                                    <X size={14} color="#fff" />
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* Gender Selection */}
                        <View style={styles.genderRow}>
                            {GENDER_OPTIONS.map((option) => (
                                <TouchableOpacity
                                    key={option.value}
                                    style={[
                                        styles.genderTab,
                                        selectedGender === option.value
                                            ? styles.genderTabActive
                                            : styles.genderTabInactive,
                                    ]}
                                    onPress={() => setValue('gender', option.value)}
                                >
                                    <Text
                                        style={[
                                            styles.genderIcon,
                                            selectedGender === option.value
                                                ? styles.genderTextActive
                                                : styles.genderTextInactive,
                                        ]}
                                    >
                                        {option.icon}
                                    </Text>
                                    <Text
                                        style={[
                                            styles.genderTabText,
                                            selectedGender === option.value
                                                ? styles.genderTextActive
                                                : styles.genderTextInactive,
                                        ]}
                                    >
                                        {option.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Full Name */}
                        <View style={styles.inputGroup}>
                            <Controller
                                control={control}
                                name="fullName"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Full Name"
                                        placeholderTextColor="#9ca3af"
                                        value={value}
                                        onChangeText={onChange}
                                        onBlur={onBlur}
                                        autoCapitalize="words"
                                        editable={!isSubmitting}
                                    />
                                )}
                            />
                            <View style={[styles.inputLine, errors.fullName && styles.inputLineError]} />
                            {errors.fullName && (
                                <Text style={styles.errorText}>{errors.fullName.message}</Text>
                            )}
                        </View>

                        {/* Email */}
                        <View style={styles.inputGroup}>
                            <Controller
                                control={control}
                                name="email"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Email ID"
                                        placeholderTextColor="#9ca3af"
                                        value={value}
                                        onChangeText={onChange}
                                        onBlur={onBlur}
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                        autoComplete="email"
                                        editable={!isSubmitting}
                                    />
                                )}
                            />
                            <View style={[styles.inputLine, errors.email && styles.inputLineError]} />
                            {errors.email && (
                                <Text style={styles.errorText}>{errors.email.message}</Text>
                            )}
                        </View>

                        {/* Password */}
                        <View style={styles.inputGroup}>
                            <View style={styles.passwordRow}>
                                <Controller
                                    control={control}
                                    name="password"
                                    render={({ field: { onChange, onBlur, value } }) => (
                                        <TextInput
                                            style={[styles.input, styles.passwordInput]}
                                            placeholder="Password"
                                            placeholderTextColor="#9ca3af"
                                            value={value}
                                            onChangeText={onChange}
                                            onBlur={onBlur}
                                            secureTextEntry={!showPassword}
                                            autoCapitalize="none"
                                            editable={!isSubmitting}
                                        />
                                    )}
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
                            <View style={[styles.inputLine, errors.password && styles.inputLineError]} />
                            {errors.password && (
                                <Text style={styles.errorText}>{errors.password.message}</Text>
                            )}
                        </View>

                        {/* Confirm Password */}
                        <View style={styles.inputGroup}>
                            <View style={styles.passwordRow}>
                                <Controller
                                    control={control}
                                    name="confirmPassword"
                                    render={({ field: { onChange, onBlur, value } }) => (
                                        <TextInput
                                            style={[styles.input, styles.passwordInput]}
                                            placeholder="Confirm Password"
                                            placeholderTextColor="#9ca3af"
                                            value={value}
                                            onChangeText={onChange}
                                            onBlur={onBlur}
                                            secureTextEntry={!showConfirmPassword}
                                            autoCapitalize="none"
                                            editable={!isSubmitting}
                                        />
                                    )}
                                />
                                <TouchableOpacity
                                    style={styles.eyeButton}
                                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                >
                                    <Text style={styles.eyeIcon}>
                                        {showConfirmPassword ? '👁' : '👁‍🗨'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <View style={[styles.inputLine, errors.confirmPassword && styles.inputLineError]} />
                            {errors.confirmPassword && (
                                <Text style={styles.errorText}>{errors.confirmPassword.message}</Text>
                            )}
                        </View>

                        {/* Role Dropdown */}
                        <View style={styles.inputGroup}>
                            <TouchableOpacity
                                style={styles.dropdown}
                                onPress={() => setShowRoleDropdown(!showRoleDropdown)}
                                disabled={isSubmitting}
                            >
                                <Text style={styles.dropdownText}>{getRoleLabel(selectedRole)}</Text>
                                <Text style={styles.dropdownIcon}>{showRoleDropdown ? '▲' : '▼'}</Text>
                            </TouchableOpacity>
                            <View style={[styles.inputLine, errors.role && styles.inputLineError]} />

                            {showRoleDropdown && (
                                <View style={styles.dropdownMenu}>
                                    {ROLE_OPTIONS.map((option) => (
                                        <TouchableOpacity
                                            key={option.value}
                                            style={[
                                                styles.dropdownItem,
                                                selectedRole === option.value && styles.dropdownItemActive,
                                            ]}
                                            onPress={() => {
                                                setValue('role', option.value);
                                                setShowRoleDropdown(false);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    styles.dropdownItemText,
                                                    selectedRole === option.value && styles.dropdownItemTextActive,
                                                ]}
                                            >
                                                {option.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}
                            {errors.role && (
                                <Text style={styles.errorText}>{errors.role.message}</Text>
                            )}
                        </View>

                        {/* Phone Number */}
                        <View style={styles.inputGroup}>
                            <View style={styles.phoneRow}>
                                <Text style={styles.phonePrefix}>+91</Text>
                                <Text style={styles.phoneSeparator}>|</Text>
                                <Controller
                                    control={control}
                                    name="phone"
                                    render={({ field: { onChange, onBlur, value } }) => (
                                        <TextInput
                                            style={[styles.input, styles.phoneInput]}
                                            placeholder="Phone Number"
                                            placeholderTextColor="#9ca3af"
                                            value={value}
                                            onChangeText={onChange}
                                            onBlur={onBlur}
                                            keyboardType="phone-pad"
                                            autoComplete="tel"
                                            editable={!isSubmitting}
                                        />
                                    )}
                                />
                            </View>
                            <View style={[styles.inputLine, errors.phone && styles.inputLineError]} />
                            {errors.phone && (
                                <Text style={styles.errorText}>{errors.phone.message}</Text>
                            )}
                        </View>

                        {/* Terms & Privacy */}
                        <Text style={styles.termsText}>
                            By registering, you agree to the{' '}
                            <Text style={styles.termsLink}>Terms & Privacy Policy</Text>
                            {' '}of NBSE, Government of Nagaland
                        </Text>

                        {/* Register Button */}
                        <TouchableOpacity
                            style={[styles.registerButton, isSubmitting && styles.buttonDisabled]}
                            onPress={handleSubmit(onSubmit)}
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text style={styles.registerButtonText}>Register</Text>
                            )}
                        </TouchableOpacity>

                        {/* Login Link */}
                        <View style={styles.footer}>
                            <Text style={styles.footerText}>Already have an account?</Text>
                            <TouchableOpacity onPress={() => router.push('/login')}>
                                <Text style={styles.loginLink}>Login</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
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
        paddingTop: 32,
        paddingBottom: 40,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: '#1a1a2e',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: '#6b7280',
        lineHeight: 20,
        marginBottom: 24,
    },

    /* ── Profile Image ── */
    imageSection: {
        alignItems: 'center',
        marginBottom: 28,
        position: 'relative',
    },
    imageContainer: {
        width: 120,
        height: 120,
        borderRadius: 60,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: '#e5e7eb',
    },
    profileImage: {
        width: '100%',
        height: '100%',
    },
    imagePlaceholder: {
        flex: 1,
        backgroundColor: '#f9fafb',
        justifyContent: 'center',
        alignItems: 'center',
    },
    imagePlaceholderText: {
        fontSize: 28,
        marginBottom: 2,
        opacity: 0.4,
    },
    imagePlaceholderLabel: {
        fontSize: 12,
        color: '#9ca3af',
        fontWeight: '500',
    },
    removeImageBtn: {
        position: 'absolute',
        top: 0,
        right: '33%',
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#ef4444',
        alignItems: 'center',
        justifyContent: 'center',
    },

    /* ── Gender ── */
    genderRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 28,
    },
    genderTab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 25,
        gap: 6,
    },
    genderTabActive: {
        backgroundColor: NAVY,
    },
    genderTabInactive: {
        backgroundColor: '#f3f4f6',
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    genderIcon: {
        fontSize: 16,
    },
    genderTabText: {
        fontSize: 15,
        fontWeight: '600',
    },
    genderTextActive: {
        color: '#ffffff',
    },
    genderTextInactive: {
        color: '#374151',
    },

    /* ── Inputs ── */
    inputGroup: {
        marginBottom: 22,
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
    inputLineError: {
        backgroundColor: '#ef4444',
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
    errorText: {
        color: '#ef4444',
        fontSize: 12,
        marginTop: 4,
    },

    /* ── Role Dropdown ── */
    dropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 4,
    },
    dropdownText: {
        fontSize: 16,
        color: '#1a1a2e',
        fontWeight: '500',
    },
    dropdownIcon: {
        fontSize: 12,
        color: '#6b7280',
    },
    dropdownMenu: {
        backgroundColor: '#ffffff',
        borderRadius: 12,
        marginTop: 4,
        borderWidth: 1,
        borderColor: '#e5e7eb',
        overflow: 'hidden',
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    dropdownItem: {
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
    },
    dropdownItemActive: {
        backgroundColor: `${NAVY}10`,
    },
    dropdownItemText: {
        fontSize: 16,
        color: '#6b7280',
    },
    dropdownItemTextActive: {
        color: NAVY,
        fontWeight: '600',
    },

    /* ── Phone ── */
    phoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    phonePrefix: {
        fontSize: 16,
        color: NAVY,
        fontWeight: '500',
        paddingVertical: 12,
    },
    phoneSeparator: {
        fontSize: 16,
        color: '#d1d5db',
        marginHorizontal: 10,
    },
    phoneInput: {
        flex: 1,
    },

    /* ── Terms ── */
    termsText: {
        fontSize: 13,
        color: '#6b7280',
        textAlign: 'center',
        lineHeight: 18,
        marginBottom: 20,
    },
    termsLink: {
        color: NAVY,
        fontWeight: '600',
    },

    /* ── Register Button ── */
    registerButton: {
        backgroundColor: NAVY,
        borderRadius: 10,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 54,
    },
    registerButtonText: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '700',
    },
    buttonDisabled: {
        backgroundColor: NAVY_LIGHT,
        opacity: 0.7,
    },

    /* ── Footer ── */
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 20,
        gap: 6,
    },
    footerText: {
        color: '#6b7280',
        fontSize: 14,
    },
    loginLink: {
        color: NAVY,
        fontSize: 14,
        fontWeight: '600',
    },
});

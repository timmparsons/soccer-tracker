import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Step 1 sends the reset email, step 2 takes the code from it. A correct code
// fires PASSWORD_RECOVERY, and the route guard in app/_layout.tsx moves on to
// reset-password from there.
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sendCode = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Enter the email you signed up with');
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(trimmed);
    setLoading(false);
    if (sendError) {
      setError(sendError.message);
      return;
    }
    if (sentTo) setNotice('New code sent. Use the latest email.');
    setSentTo(trimmed);
  };

  const verifyCode = async () => {
    if (!sentTo) return;
    const token = code.trim();
    if (!/^\d{6,10}$/.test(token)) {
      setError('Enter the code from the email');
      return;
    }
    setError(null);
    setLoading(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: sentTo,
      token,
      type: 'recovery',
    });
    setLoading(false);
    if (verifyError) setError("That code didn't work. Check it, or send a new one.");
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps='handled'
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()} hitSlop={10}>
            <Ionicons name='chevron-back' size={24} color='#1a1a2e' />
          </TouchableOpacity>

          <View style={styles.header}>
            <Text style={styles.title}>{sentTo ? 'Check your email' : 'Forgot password?'}</Text>
            <Text style={styles.subtitle}>
              {sentTo
                ? `If ${sentTo} has an account, we sent it a code. Enter it below.`
                : "We'll email you a code to set a new password."}
            </Text>
          </View>

          <View style={styles.card}>
            {sentTo ? (
              <>
                <Text style={styles.inputLabel}>Code</Text>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  placeholder='123456'
                  placeholderTextColor='#B0BEC5'
                  keyboardType='number-pad'
                  autoComplete='one-time-code'
                  textContentType='oneTimeCode'
                  maxLength={10}
                  style={[styles.inputContainer, styles.codeInput]}
                  autoFocus
                />
              </>
            ) : (
              <>
                <Text style={styles.inputLabel}>Email</Text>
                <View style={styles.inputContainer}>
                  <Ionicons name='mail-outline' size={20} color='#78909C' />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder='Enter your email'
                    placeholderTextColor='#B0BEC5'
                    autoCapitalize='none'
                    keyboardType='email-address'
                    autoComplete='email'
                    style={styles.input}
                  />
                </View>
              </>
            )}

            {error && <Text style={styles.error}>{error}</Text>}
            {notice && !error && <Text style={styles.notice}>{notice}</Text>}

            <TouchableOpacity
              style={styles.submitButton}
              onPress={sentTo ? verifyCode : sendCode}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color='#FFF' />
              ) : (
                <Text style={styles.submitButtonText}>{sentTo ? 'Continue' : 'Send code'}</Text>
              )}
            </TouchableOpacity>

            {sentTo && (
              <View style={styles.links}>
                <TouchableOpacity onPress={sendCode} disabled={loading} hitSlop={8}>
                  <Text style={styles.link}>Send a new code</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setSentTo(null);
                    setCode('');
                    setError(null);
                    setNotice(null);
                  }}
                  hitSlop={8}
                >
                  <Text style={styles.link}>Use a different email</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 40,
    flexGrow: 1,
    justifyContent: 'center',
  },
  backButton: {
    position: 'absolute',
    top: 8,
    left: 16,
    zIndex: 1,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#78909C',
    textAlign: 'center',
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 8,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 8,
    marginLeft: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#E8EAF6',
    paddingHorizontal: 16,
    gap: 12,
  },
  input: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16,
    color: '#1a1a2e',
    fontWeight: '600',
    // Fabric recycles native inputs; without an explicit 0 the code field's spacing leaks in
    letterSpacing: 0,
  },
  codeInput: {
    paddingVertical: 16,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 6,
    textAlign: 'center',
    color: '#1a1a2e',
  },
  error: {
    color: '#E53935',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
  },
  notice: {
    color: '#31af4d',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
  },
  submitButton: {
    marginTop: 20,
    backgroundColor: '#ffb724',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  submitButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  link: {
    color: '#1f89ee',
    fontSize: 15,
    fontWeight: '700',
  },
});

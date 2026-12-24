import { Button, Card, ErrorNotice, StackScreen, TextField, UI } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "reset">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestOtp = async () => {
    if (!email.trim()) return setError("Enter your registered email address.");
    setBusy(true); setError(null);
    try {
      await api.post("/api/auth/forgot-password", { email: email.trim() }, false);
      setStep("reset");
      Alert.alert("Check your email", "If an active account uses this address, a 6-digit OTP has been sent. It expires in 10 minutes.");
    } catch (err) { setError(errorMessage(err, "Could not request a password reset.")); }
    finally { setBusy(false); }
  };

  const reset = async () => {
    if (!otp.trim()) return setError("Enter the OTP from your email.");
    if (password.length < 8) return setError("New password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true); setError(null);
    try {
      await api.post("/api/auth/reset-password", { email: email.trim(), otp: otp.trim(), newPassword: password }, false);
      Alert.alert("Password reset", "Your password has been changed. Sign in with your new password.", [
        { text: "Go to Login", onPress: () => router.replace("/login") },
      ]);
    } catch (err) { setError(errorMessage(err, "Could not reset your password.")); }
    finally { setBusy(false); }
  };

  return (
    <StackScreen title="Reset Password" subtitle={step === "email" ? "We will email you a one-time code" : "Enter the OTP and choose a new password"} onBack={() => router.back()}>
      {error ? <ErrorNotice message={error} /> : null}
      <Card>
        {step === "email" ? (
          <>
            <TextField label="Registered email *" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@example.com" />
            <Button title="Send OTP" onPress={requestOtp} loading={busy} />
          </>
        ) : (
          <>
            <Text style={styles.sentTo}>Code sent to {email}</Text>
            <TextField label="6-digit OTP *" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} />
            <TextField label="New password *" value={password} onChangeText={setPassword} secureTextEntry hint="At least 8 characters." />
            <TextField label="Confirm new password *" value={confirm} onChangeText={setConfirm} secureTextEntry />
            <Button title="Reset Password" onPress={reset} loading={busy} />
            <Button title="Send a new code" variant="ghost" onPress={() => { setStep("email"); setOtp(""); setError(null); }} />
          </>
        )}
      </Card>
    </StackScreen>
  );
}

const styles = StyleSheet.create({ sentTo: { fontSize: 13, color: UI.muted, marginBottom: 14 } });

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  QrCode,
  KeyRound,
  Mail,
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  Eye,
  EyeOff,
  Languages,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { QRScannerModal } from "./QRScannerModal";
import { RegionalLanguageSection } from "./RegionalLanguageSection";
import { LANGUAGES, useI18n } from "@/lib/i18n";
import { speakText } from "@/lib/voiceParser";
import { connectSeniorToCaregiver } from "@/lib/caregiverConnectionService";
import { MemoryBondLogo } from "./MemoryBondLogo";
import { SeniorInterestsScreen } from "./SeniorInterestsScreen";
import {
  saveActiveSession,
  authenticateLocalCaregiverAccount,
  hasLocalCaregiverAccount,
  isConnectionOrConfigError,
  registerLocalCaregiverAccount,
  updateLocalCaregiverPassword,
} from "@/lib/authGuards";
import { syncUserProfile, checkOAuthRedirectError } from "@/lib/userProfileService";

interface LoginScreenProps {
  store: MemoryBondStore;
  onAuthenticated: (role: "caregiver" | "senior") => void;
}

export function LoginScreen({ store, onAuthenticated }: LoginScreenProps) {
  const { lang, setLang, t } = useI18n();

  // Onboarding Stage: 'language' (First Screen) -> 'role' -> 'senior_interests' -> 'senior_auth' | 'caregiver_auth'
  const [stage, setStage] = useState<"language" | "role" | "senior_interests" | "caregiver_auth" | "senior_auth">("language");

  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");

  // Caregiver form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showLocalReset, setShowLocalReset] = useState(false);
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoadingProvider, setOauthLoadingProvider] = useState<"google" | "facebook" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Real Senior Supabase Auth state (creates genuine persistent UUID — never timestamp IDs)
  const [seniorAuthMode, setSeniorAuthMode] = useState<"signin" | "signup">("signin");
  const [seniorEmail, setSeniorEmail] = useState("");
  const [seniorPassword, setSeniorPassword] = useState("");
  const [seniorCloudLoading, setSeniorCloudLoading] = useState(false);
  const [seniorCloudError, setSeniorCloudError] = useState<string | null>(null);
  const [seniorCloudSuccess, setSeniorCloudSuccess] = useState<string | null>(null);
  const [verifiedSeniorUuid, setVerifiedSeniorUuid] = useState<string | null>(null);


  // Check for OAuth redirect errors upon returning from Google / Facebook
  useEffect(() => {
    const redirectErr = checkOAuthRedirectError();
    if (redirectErr) {
      setErrorMessage(redirectErr);
      setStage("caregiver_auth");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.hash = "";
        url.search = "";
        window.history.replaceState(null, "", url.toString());
      }
    }
  }, []);

  // Senior linking state
  const [connectionCode, setConnectionCode] = useState("");
  const [seniorName, setSeniorName] = useState(store.profile.full_name || "Ramesh Sharma");
  const [seniorInterests, setSeniorInterests] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("mb_senior_interests");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return store.profile.interests && store.profile.interests.length > 0
      ? store.profile.interests
      : ["music", "gardening", "family"];
  });
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [linkingError, setLinkingError] = useState<string | null>(null);
  const [linkingSuccess, setLinkingSuccess] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);

  // Helper to retrieve or create caregiver unique pairing code
  const getOrCreateCaregiverCode = (caregiverId: string) => {
    let existing = localStorage.getItem(`mb_cg_code_${caregiverId}`);
    if (!existing) {
      const randomSuffix = Math.floor(100000 + Math.random() * 900000);
      existing = `MB-CG-${randomSuffix}`;
      localStorage.setItem(`mb_cg_code_${caregiverId}`, existing);
      localStorage.setItem("mb_caregiver_unique_code", existing);

      const registered = JSON.parse(localStorage.getItem("mb_registered_caregiver_codes") || "[]");
      if (!registered.includes(existing)) {
        registered.push(existing);
        localStorage.setItem("mb_registered_caregiver_codes", JSON.stringify(registered));
      }
    }
    return existing;
  };

  const completeCaregiverSignIn = (params: {
    userId: string;
    email: string;
    fullName: string;
    caregiverCode?: string;
    message: string;
  }) => {
    const caregiverCode = params.caregiverCode || getOrCreateCaregiverCode(params.userId);
    saveActiveSession({
      userId: params.userId,
      role: "caregiver",
      email: params.email,
      fullName: params.fullName,
      caregiverCode,
    });
    localStorage.setItem("mb_welcome_completed", "true");

    store.updateProfile({
      full_name: params.fullName,
      role: "caregiver",
    });
    store.setRole("caregiver");
    store.reloadUserData?.();

    setSuccessMessage(params.message);
    setTimeout(() => {
      onAuthenticated("caregiver");
    }, 500);
  };

  // CAREGIVER AUTHENTICATION
  const handleCaregiverAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (authMode === "signup") {
        const emailTrimmed = email.trim();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailTrimmed || !emailRegex.test(emailTrimmed)) {
          throw new Error("Please enter a valid email address.");
        }
        if (!password || password.length < 6) {
          throw new Error("Password must be at least 6 characters long.");
        }
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }

        let cloudData: { user: Parameters<typeof syncUserProfile>[0] | null; session: unknown } | null = null;
        let cloudError: unknown = null;
        try {
          const res = await supabase.auth.signUp({
            email: emailTrimmed,
            password,
            options: {
              data: {
                full_name: fullName.trim() || "Caregiver",
                role: "caregiver",
              },
            },
          });
          cloudData = res.data;
          cloudError = res.error;
        } catch (thrown) {
          cloudError = thrown;
        }

        if (cloudError) {
          const errObj = typeof cloudError === "object" && cloudError !== null ? (cloudError as Record<string, unknown>) : null;
          const errLower = String(errObj?.message || (cloudError instanceof Error ? cloudError.message : "")).toLowerCase();
          if (errLower.includes("already registered") || errLower.includes("already exists")) {
            throw new Error("An account with this email already exists. Please sign in instead.");
          }
          if (isConnectionOrConfigError(cloudError) || errObj?.status === 429 || errLower.includes("rate limit")) {
            if (hasLocalCaregiverAccount(emailTrimmed)) {
              throw new Error("An account with this email already exists on this device. Please sign in with your password.");
            }
            const localAcc = await registerLocalCaregiverAccount({
              email: emailTrimmed,
              password,
              fullName: fullName.trim() || "Caregiver",
              cloudSynced: false,
            });
            completeCaregiverSignIn({
              userId: localAcc.userId,
              email: localAcc.email,
              fullName: localAcc.fullName,
              caregiverCode: localAcc.caregiverCode,
              message: "Caregiver account created! Opening Caregiver Dashboard...",
            });
            return;
          }
          throw cloudError;
        }

        if (cloudData?.user) {
          const synced = await syncUserProfile(cloudData.user, "caregiver");
          const caregiverCode = getOrCreateCaregiverCode(cloudData.user.id);
          const resolvedName = synced.full_name || fullName.trim() || "Caregiver";

          await registerLocalCaregiverAccount({
            email: cloudData.user.email || emailTrimmed,
            password,
            fullName: resolvedName,
            userId: cloudData.user.id,
            caregiverCode,
            cloudSynced: true,
          });

          if (!cloudData.session) {
            setSuccessMessage("Caregiver account created! Your credentials are also saved on this device so you can sign in anytime.");
          } else {
            completeCaregiverSignIn({
              userId: cloudData.user.id,
              email: cloudData.user.email || emailTrimmed,
              fullName: resolvedName,
              caregiverCode,
              message: "Caregiver account created! Opening Caregiver Dashboard...",
            });
          }
        }
      } else {
        // Sign in - tries cloud first, then verifies against saved device account
        const emailTrimmed = email.trim();
        if (!emailTrimmed || !password.trim()) {
          throw new Error("Please enter both your email and password.");
        }

        let cloudUser: Parameters<typeof syncUserProfile>[0] | null = null;
        let cloudError: unknown = null;
        try {
          const res = await supabase.auth.signInWithPassword({
            email: emailTrimmed,
            password,
          });
          cloudUser = res.data?.user || null;
          cloudError = res.error;
        } catch (thrown) {
          cloudError = thrown;
        }

        if (cloudUser) {
          const synced = await syncUserProfile(cloudUser, "caregiver");
          const caregiverCode = getOrCreateCaregiverCode(cloudUser.id);
          const name = synced.full_name || cloudUser.user_metadata?.full_name || emailTrimmed.split("@")[0] || "Caregiver";

          await registerLocalCaregiverAccount({
            email: cloudUser.email || emailTrimmed,
            password,
            fullName: name,
            userId: cloudUser.id,
            caregiverCode,
            cloudSynced: true,
          });

          completeCaregiverSignIn({
            userId: cloudUser.id,
            email: cloudUser.email || emailTrimmed,
            fullName: name,
            caregiverCode,
            message: "Welcome back! Opening Caregiver Dashboard...",
          });
          return;
        }

        const cloudErrObj = typeof cloudError === "object" && cloudError !== null ? (cloudError as Record<string, unknown>) : null;
        const errLower = String(cloudErrObj?.message || (cloudError instanceof Error ? cloudError.message : "")).toLowerCase();
        const isInvalidCreds = errLower.includes("invalid login credentials") || cloudErrObj?.status === 400;
        const isNetworkOrConfig = isConnectionOrConfigError(cloudError);

        if (isNetworkOrConfig || isInvalidCreds || !cloudUser) {
          const localAuth = await authenticateLocalCaregiverAccount(emailTrimmed, password);
          if (localAuth.ok) {
            completeCaregiverSignIn({
              userId: localAuth.account.userId,
              email: localAuth.account.email,
              fullName: localAuth.account.fullName,
              caregiverCode: localAuth.account.caregiverCode,
              message: "Welcome back! Signed in with your saved account...",
            });
            return;
          }
          if (localAuth.reason === "wrong_password") {
            throw new Error("Incorrect password for this account. Please enter your saved password or tap 'Forgot password?'.");
          }
        }

        if (errLower.includes("email not confirmed")) {
          throw new Error("Your email address is not verified yet. Please check your email inbox for the confirmation link.");
        }
        if (isNetworkOrConfig) {
          throw new Error("No saved account found for this email while offline. Tap 'Create Account' above to register, or use 1-Click Demo Access below.");
        }
        if (isInvalidCreds) {
          throw new Error("Incorrect email or password. If you don't have an account yet, tap 'Create Account' above.");
        }
        throw cloudError || new Error("No account found with this email. Please create an account first.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setErrorMessage(msg || "Authentication failed. Please check credentials or use Demo Access below.");
    } finally {
      setIsLoading(false);
    }
  };

  // PASSWORD RECOVERY / FORGOT PASSWORD
  const handleForgotPassword = async () => {
    const emailTrimmed = email.trim();
    if (!emailTrimmed) {
      setErrorMessage("Please enter your email address in the field above first, then click 'Forgot password?'.");
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setShowLocalReset(false);
    try {
      const redirectOrigin = typeof window !== "undefined"
        ? window.location.origin
        : "https://memory-bond-ai.lovable.app";
      const { error } = await supabase.auth.resetPasswordForEmail(emailTrimmed, {
        redirectTo: `${redirectOrigin}/`,
      });
      if (error) throw error;
      setSuccessMessage(`Password recovery instructions sent to ${emailTrimmed}! Please check your email inbox.`);
    } catch (err: unknown) {
      if (isConnectionOrConfigError(err) && hasLocalCaregiverAccount(emailTrimmed)) {
        setShowLocalReset(true);
        setSuccessMessage("Cloud email reset is offline right now, so you can set a new password for your saved account below.");
      } else if (isConnectionOrConfigError(err)) {
        setErrorMessage("Cloud password reset is currently unavailable offline, and no saved account was found for this email. You can create an account or use 1-Click Demo Access.");
      } else {
        const msg = err instanceof Error ? err.message : undefined;
        setErrorMessage(msg || "Could not send password reset email. Please verify your email and try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLocalPasswordReset = async () => {
    const emailTrimmed = email.trim();
    if (!resetNewPassword || resetNewPassword.length < 6) {
      setErrorMessage("New password must be at least 6 characters long.");
      return;
    }
    const updated = await updateLocalCaregiverPassword(emailTrimmed, resetNewPassword);
    if (updated) {
      setPassword(resetNewPassword);
      setResetNewPassword("");
      setShowLocalReset(false);
      setErrorMessage(null);
      setSuccessMessage("Password updated! Tap 'Sign In to Caregiver Portal' to continue.");
    } else {
      setErrorMessage("Could not find a saved account for this email.");
    }
  };

  // OAUTH SOCIAL SIGN IN (Google / Facebook)
  const handleOAuthLogin = async (provider: "google" | "facebook") => {
    setIsLoading(true);
    setOauthLoadingProvider(provider);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const redirectOrigin = typeof window !== "undefined"
        ? window.location.origin
        : "https://memory-bond-ai.lovable.app";
      // Redirect back to root — Supabase session is restored via onAuthStateChange
      const redirectTo = `${redirectOrigin}/`;

      const options: {
        redirectTo: string;
        scopes?: string;
        queryParams?: Record<string, string>;
      } = {
        redirectTo,
        scopes: provider === "google" ? "email profile openid" : "email,public_profile",
      };

      if (provider === "google") {
        options.queryParams = {
          access_type: "offline",
          prompt: "select_account",
        };
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options,
      });

      if (error) {
        const msg = error.message?.toLowerCase() || "";
        const providerName = provider === "google" ? "Google" : "Facebook";

        // Provider not configured or enabled in Supabase Dashboard (HTTP 400 validation_failed)
        if (
          msg.includes("provider is not enabled") ||
          msg.includes("unsupported provider") ||
          msg.includes("validation_failed") ||
          msg.includes("provider google") ||
          msg.includes("provider facebook") ||
          error.status === 400
        ) {
          throw new Error(
            `${providerName} Login is not yet enabled in your Supabase project (yusljlvaoxsotdbzzhfi). ` +
            `Please enable ${providerName} in Supabase Dashboard → Authentication → Providers, ` +
            `and enter your ${provider === "google" ? "Google Client ID and Client Secret" : "Meta App ID and App Secret"}. ` +
            `In the meantime, you can sign in directly using Email & Password or 1-Click Demo Login below.`
          );
        }
        // Network/connection error
        if (isConnectionOrConfigError(error)) {
          throw new Error(
            `Could not reach ${providerName} sign-in right now. Please sign in with Email & Password or Create Account above, or use 1-Click Demo Access below.`
          );
        }
        throw error;
      }

      // If Supabase provides direct URL, assign window location
      if (data?.url && typeof window !== "undefined") {
        window.location.assign(data.url);
      }
      // If no error, browser navigates to Google/Facebook OAuth consent screen.
    } catch (err: any) {
      console.error(`[Auth] ${provider} OAuth error:`, err);
      setErrorMessage(
        err.message ||
        `${provider === "google" ? "Google" : "Facebook"} sign-in could not be completed. Please use email and password instead.`
      );
      setIsLoading(false);
      setOauthLoadingProvider(null);
    }
  };


  // ONE-CLICK CAREGIVER DEMO LOGIN (Priya Patel)
  const handleDemoCaregiverLogin = () => {
    const demoId = "cg_demo_priya";
    const caregiverCode = getOrCreateCaregiverCode(demoId);

    saveActiveSession({
      userId: demoId,
      role: "caregiver",
      email: "priya.patel@memorybond.org",
      fullName: "Priya Patel (Caregiver)",
      caregiverCode,
    });
    localStorage.setItem("mb_welcome_completed", "true");

    store.resetToDemoData?.();
    store.updateProfile({
      full_name: "Priya Patel (Caregiver)",
      role: "caregiver",
    });
    store.setRole("caregiver");

    setSuccessMessage("Opening Caregiver Dashboard for Priya Patel...");
    setTimeout(() => {
      onAuthenticated("caregiver");
    }, 500);
  };

  // REAL SENIOR SUPABASE AUTH (Sign In / Create Account — genuine persistent UUID)
  const handleSeniorCloudAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSeniorCloudError(null);
    setSeniorCloudSuccess(null);
    const mail = seniorEmail.trim().toLowerCase();
    if (!mail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setSeniorCloudError("Please enter a valid email address.");
      return;
    }
    if (!seniorPassword || seniorPassword.length < 6) {
      setSeniorCloudError("Password must be at least 6 characters.");
      return;
    }
    setSeniorCloudLoading(true);
    try {
      const displayName = seniorName.trim() || mail.split("@")[0] || "Senior";
      if (seniorAuthMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password: seniorPassword,
          options: {
            data: { full_name: displayName, role: "senior" },
          },
        });
        if (error) {
          setSeniorCloudError(error.message);
          return;
        }
        if (data?.user?.id && data?.session) {
          setVerifiedSeniorUuid(data.user.id);
          await syncUserProfile(data.user, "senior").catch(() => {});
          saveActiveSession({
            userId: data.user.id,
            role: "senior",
            email: data.user.email,
            fullName: displayName,
            interests: seniorInterests,
          });
          localStorage.setItem("mb_welcome_completed", "true");
          store.updateProfile({ id: data.user.id, full_name: displayName, role: "senior", onboarded: true, interests: seniorInterests });
          store.setRole("senior");
          store.reloadUserData?.();
          setSeniorCloudSuccess("Account created! You can now pair with a caregiver or continue below.");
        } else {
          setSeniorCloudSuccess("Account created! Please verify your email, then sign in.");
          setSeniorAuthMode("signin");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: mail,
          password: seniorPassword,
        });
        if (error) {
          setSeniorCloudError(error.message);
          return;
        }
        const user = data?.user;
        if (!user?.id) {
          setSeniorCloudError("Sign in did not return a valid user account.");
          return;
        }
        const finalName = (user.user_metadata?.full_name as string) || displayName;
        setVerifiedSeniorUuid(user.id);
        setSeniorName(finalName);
        await syncUserProfile(user, "senior").catch(() => {});
        saveActiveSession({
          userId: user.id,
          role: "senior",
          email: user.email,
          fullName: finalName,
          interests: seniorInterests,
        });
        localStorage.setItem("mb_welcome_completed", "true");
        store.updateProfile({ id: user.id, full_name: finalName, role: "senior", onboarded: true, interests: seniorInterests });
        store.setRole("senior");
        store.reloadUserData?.();
        setSeniorCloudSuccess("Signed in! You can link with a caregiver code or continue directly.");
      }
    } catch (err: unknown) {
      setSeniorCloudError(err instanceof Error ? err.message : "Could not complete Senior authentication.");
    } finally {
      setSeniorCloudLoading(false);
    }
  };

  // SENIOR ACCOUNT LINKING VIA CODE / QR
  const handleVerifyAndLinkSenior = async (codeToVerify: string) => {
    if (isLinking) return;
    const rawInput = codeToVerify.trim();
    const isSignedQrToken = rawInput.startsWith("MBP1.") || rawInput.startsWith("mbp1.");
    const cleanCode = isSignedQrToken ? rawInput : rawInput.toUpperCase();
    const isDemoCode = cleanCode === "MB-CG-781042" || cleanCode === "MB-CAREGIVER-2026";
    setLinkingError(null);
    setLinkingSuccess(null);
    setIsLinking(true);

    try {
      const result = await connectSeniorToCaregiver({
        code: cleanCode,
        seniorId: verifiedSeniorUuid || (isDemoCode ? "senior_demo" : undefined),
        seniorName: seniorName.trim() || store.profile.full_name || "Senior",
        store,
        currentLanguage: lang,
        timeoutMs: 8000,
      });

      if (!result.success) {
        setLinkingError(result.error || "Could not link to caregiver. Please verify the code and try again.");
        return;
      }

      const resolvedCode = result.code || cleanCode;
      const displayName = result.caregiverName || "Caregiver";
      const successMsg = result.databasePersisted
        ? `Verified cloud link with Caregiver ${displayName} (${resolvedCode})!`
        : result.alreadyConnected
          ? `Already linked to Caregiver (${resolvedCode})!`
          : `Demo link with Caregiver ${displayName} (${resolvedCode})!`;

      setLinkingSuccess(successMsg);

      const resolvedSeniorId = verifiedSeniorUuid || "senior_demo";
      saveActiveSession({
        userId: resolvedSeniorId,
        role: "senior",
        fullName: seniorName.trim() || store.profile.full_name || "Senior",
        caregiverCode: resolvedCode,
        interests: seniorInterests,
      });
      localStorage.setItem("mb_welcome_completed", "true");

      store.updateProfile({
        id: resolvedSeniorId,
        full_name: seniorName.trim() || store.profile.full_name || "Senior",
        role: "senior",
        onboarded: true,
        interests: seniorInterests,
      });
      store.setRole("senior");
      store.reloadUserData?.();

      setTimeout(() => {
        onAuthenticated("senior");
      }, 600);
    } catch (err: any) {
      console.error("Connection error:", err);
      setLinkingError(err?.message || "An unexpected error occurred during connection.");
    } finally {
      setIsLinking(false);
    }
  };

  // DIRECT SENIOR ENTRY
  const handleDirectSeniorContinue = () => {
    if (isLinking) return;
    const seniorId = "senior_demo";
    const name = seniorName.trim() || "Meena Patel";

    saveActiveSession({
      userId: seniorId,
      role: "senior",
      fullName: name,
      interests: seniorInterests,
    });
    localStorage.setItem("mb_welcome_completed", "true");

    store.resetToDemoData?.();
    store.updateProfile({
      full_name: name,
      role: "senior",
      onboarded: true,
      interests: seniorInterests,
    });
    store.setRole("senior");
    onAuthenticated("senior");
  };

  // ==========================================================================
  // SCREEN 1: LANGUAGE SELECTION (First Screen on App Start)
  // ==========================================================================
  if (stage === "language") {
    return (
      <div className="min-h-screen bg-ambient flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300">
        <div className="w-full max-w-xl rounded-3xl bg-white border border-sky-100 shadow-xl p-5 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="flex justify-center pb-1">
              <MemoryBondLogo variant="horizontal" size="sm" />
            </div>
            <div className="inline-flex items-center gap-2 text-primary bg-primary/10 px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wider">
              <Languages className="h-3.5 w-3.5" /> {lang === "en" ? "Language" : (t("language") || "Language")}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-foreground font-display">
              {lang === "en" ? "Choose Your Language" : (t("selectLanguage") || "Choose Your Language")}
            </h2>
            <p className="text-sm text-muted-foreground font-medium">
              {lang === "en"
                ? "Select the language you feel most comfortable speaking and reading"
                : (t("chooseLanguageSubtitle") || "Select the language you feel most comfortable speaking and reading")}
            </p>
          </div>

          {/* Clean Expandable Regional Languages Panel */}
          <RegionalLanguageSection
            store={store}
            defaultExpanded={true}
            className="border-primary/25"
          />

          {/* Continue to Login */}
          <div className="space-y-2 pt-3 border-t border-border">
            <Button
              size="lg"
              onClick={() => setStage("role")}
              className="w-full h-13 rounded-2xl font-black text-base bg-primary hover:bg-primary/90 text-white shadow-md gap-2 cursor-pointer"
            >
              <span>{lang === "en" ? "Continue" : (t("continue") || "Continue")}</span>
              <ArrowRight className="h-5 w-5" />
            </Button>
            <div className="text-center text-xs text-muted-foreground font-semibold">
              {lang === "en" ? "Step 1 of 2" : "चरण 1 / 2"}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // SCREEN 3: 2-ROLE SELECTION (Senior vs Caregiver)
  // ==========================================================================
  if (stage === "role") {
    return (
      <div className="min-h-screen bg-ambient flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300">
        <div className="w-full max-w-xl rounded-3xl bg-white border border-sky-100 shadow-xl p-6 sm:p-10 space-y-7">
          <div className="text-center space-y-2">
            <div className="flex justify-center pb-1">
              <MemoryBondLogo variant="horizontal" size="sm" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-foreground font-display">
              {t("rolePrompt") || "What is your role?"}
            </h2>
            <p className="text-sm text-muted-foreground font-medium">
              {t("chooseRole") || "Please choose how you will be using Memory Bond today"}
            </p>
          </div>

          {/* 2 Large Role Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Senior Card */}
            <button
              type="button"
              onClick={() => setStage("senior_interests")}
              className="group p-6 rounded-3xl border-2 border-amber-200 hover:border-amber-400 bg-amber-50/40 hover:bg-amber-50 text-left space-y-3.5 transition-all cursor-pointer hover:shadow-md hover:scale-[1.01]"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-3xl group-hover:scale-110 transition-transform">
                👴
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-black text-foreground group-hover:text-amber-900 font-display">
                  {t("roleSenior") || "Senior"}
                </h3>
                <p className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                  {t("selfElderly") || "Self / Elderly"}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                  {t("roleSeniorDesc") || "Gentle reminders, medicine alerts, voice conversations, and brain games."}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-900 pt-1">
                <span>{t("enterSenior") || "Enter as Senior"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>

            {/* Caregiver Card */}
            <button
              type="button"
              onClick={() => setStage("caregiver_auth")}
              className="group p-6 rounded-3xl border-2 border-sky-200 hover:border-sky-400 bg-sky-50/40 hover:bg-sky-50 text-left space-y-3.5 transition-all cursor-pointer hover:shadow-md hover:scale-[1.01]"
            >
              <div className="w-14 h-14 rounded-2xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-3xl group-hover:scale-110 transition-transform">
                👨‍👩‍👧
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-black text-foreground group-hover:text-primary font-display">
                  {t("roleCaregiver") || "Caregiver / Family"}
                </h3>
                <p className="text-xs font-bold text-primary uppercase tracking-wider">
                  {t("familyGuardian") || "Son, Daughter, Guardian"}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                  {t("roleCaregiverDesc") || "Manage medicines, schedule reminders, add family photos, and track wellness."}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-black text-primary pt-1">
                <span>{t("enterCaregiver") || "Enter as Caregiver"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          </div>

          <div className="flex justify-between items-center pt-2">
            <Button
              variant="ghost"
              onClick={() => setStage("language")}
              className="text-xs font-bold text-muted-foreground cursor-pointer gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {t("changeLanguage") || "Change Language"}
            </Button>
            <span className="text-xs text-muted-foreground font-semibold">
              {t("step2of2") || "Step 2 of 2"}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // SCREEN 3B: SENIOR INTEREST SELECTION (NEW STEP)
  // ==========================================================================
  if (stage === "senior_interests") {
    return (
      <SeniorInterestsScreen
        initialInterests={seniorInterests}
        onContinue={(selected) => {
          setSeniorInterests(selected);
          store.updateProfile({ interests: selected });
          try {
            localStorage.setItem("mb_senior_interests", JSON.stringify(selected));
          } catch {}
          setStage("senior_auth");
        }}
        onBack={() => setStage("role")}
      />
    );
  }

  // ==========================================================================
  // SCREEN 4A: SENIOR LINKING & ACCESS
  // ==========================================================================
  if (stage === "senior_auth") {
    const isHindi = lang === "hi";
    const isGujarati = lang === "gu";

    const labels = {
      title: isHindi ? "सीनियर एक्सेस" : isGujarati ? "સિનિયર એક્સેસ" : "Senior Access",
      subtitle: isHindi
        ? "अपने केयरगिवर के साथ त्वरित लिंक"
        : isGujarati
        ? "તમારા કેરગીવર સાથે ઝડપી લિંક"
        : "Quick link with your caregiver",
      nameQuestion: isHindi ? "आपका नाम क्या है?" : isGujarati ? "તમારું નામ શું છે?" : "What is your name?",
      namePlaceholder: isHindi ? "उदा. रमेश शर्मा" : isGujarati ? "દા.ત. રમેશ શર્મા" : "e.g. Ramesh Sharma",
      connectHeader: isHindi
        ? "केयरगिवर के खाते से जुड़ें"
        : isGujarati
        ? "કેરગીવરના ખાતા સાથે જોડાઓ"
        : "Connect to Caregiver's Account",
      scanQrBtn: isHindi
        ? "केयरगिवर का क्यूआर कोड स्कैन करें"
        : isGujarati
        ? "કેરગીવરનો QR કોડ સ્કેન કરો"
        : "Scan Caregiver's QR Code",
      orManual: isHindi
        ? "या केयरगिवर कनेक्शन कोड टाइप करें:"
        : isGujarati
        ? "અથવા કેરગીવર કનેક્શન કોડ લખો:"
        : "Or Type Caregiver Connection Code:",
      linkBtn: isHindi ? "जोड़ें" : isGujarati ? "જોડો" : "Link",
      linkingBtn: isHindi ? "जोड़ रहा है..." : isGujarati ? "જોડાઈ રહ્યું છે..." : "Linking...",
      useDemo: isHindi
        ? "डेमो कोड का उपयोग करें: MB-CG-781042"
        : isGujarati
        ? "ડેમો કોડ વાપરો: MB-CG-781042"
        : "Use Demo Code: MB-CG-781042",
      continueDirect: isHindi
        ? "सीधे सीनियर के रूप में जारी रखें"
        : isGujarati
        ? "સીધા સિનિયર તરીકે ચાલુ રાખો"
        : "Continue Directly as Senior",
    };

    return (
      <div className="min-h-screen bg-ambient flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300">
        <div className="w-full max-w-md rounded-3xl bg-white border border-sky-100 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <button
              onClick={() => setStage("senior_interests")}
              disabled={isLinking}
              className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="text-center">
              <div className="flex justify-center pb-1">
                <MemoryBondLogo variant="horizontal" size="sm" />
              </div>
              <h2 className="text-xl font-black text-foreground font-display">{labels.title}</h2>
              <p className="text-xs text-muted-foreground font-medium">{labels.subtitle}</p>
            </div>
            <div className="w-8" />
          </div>

          {/* Senior Name Input */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-foreground">{labels.nameQuestion}</Label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={seniorName}
                onChange={(e) => setSeniorName(e.target.value)}
                disabled={isLinking}
                placeholder={labels.namePlaceholder}
                className="h-12 pl-10 text-base font-bold rounded-2xl bg-secondary/30"
              />
            </div>
          </div>

          {/* Real Senior Supabase Auth (Email & Password — persistent UUID) */}
          <form onSubmit={handleSeniorCloudAuth} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                {seniorAuthMode === "signup" ? "Create Senior Account" : "Senior Sign In"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSeniorAuthMode((m) => (m === "signin" ? "signup" : "signin"));
                  setSeniorCloudError(null);
                  setSeniorCloudSuccess(null);
                }}
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                {seniorAuthMode === "signup" ? "Have account? Sign in" : "New? Create account"}
              </button>
            </div>
            <Input
              type="email"
              name="seniorEmail"
              autoComplete="email"
              value={seniorEmail}
              onChange={(e) => setSeniorEmail(e.target.value)}
              placeholder="senior@example.com"
              className="h-11 rounded-xl bg-white text-sm"
            />
            <Input
              type="password"
              name="seniorPassword"
              autoComplete={seniorAuthMode === "signup" ? "new-password" : "current-password"}
              value={seniorPassword}
              onChange={(e) => setSeniorPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="h-11 rounded-xl bg-white text-sm"
            />
            {seniorCloudError && (
              <div role="alert" className="text-xs font-semibold text-destructive">
                {seniorCloudError}
              </div>
            )}
            {seniorCloudSuccess && (
              <div role="status" className="text-xs font-semibold text-emerald-700">
                {seniorCloudSuccess}
              </div>
            )}
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={seniorCloudLoading}
                className="flex-1 h-11 rounded-xl font-bold text-xs cursor-pointer"
              >
                {seniorCloudLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : seniorAuthMode === "signup" ? (
                  "Create Account"
                ) : (
                  "Sign In"
                )}
              </Button>
              {verifiedSeniorUuid && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onAuthenticated("senior")}
                  className="h-11 rounded-xl font-bold text-xs cursor-pointer"
                >
                  Open Home
                </Button>
              )}
            </div>
          </form>

          {/* Pairing Options */}
          <div className="p-4 rounded-2xl bg-sky-50/50 border border-sky-100 space-y-3.5">
            <div className="text-xs font-bold text-sky-900 uppercase tracking-wider text-center">
              {labels.connectHeader}
            </div>

            {/* Option 1: Scan QR Code */}
            <Button
              type="button"
              disabled={isLinking}
              onClick={() => setIsScannerOpen(true)}
              className="w-full h-12 rounded-2xl font-black text-sm bg-primary hover:bg-primary/90 text-white shadow-sm gap-2 cursor-pointer disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              {labels.scanQrBtn}
            </Button>

            {/* Option 2: Manual Code */}
            <div className="space-y-1.5 pt-1">
              <Label className="text-xs font-bold text-muted-foreground">
                {labels.orManual}
              </Label>
              <div className="flex gap-2">
                <Input
                  value={connectionCode}
                  onChange={(e) => setConnectionCode(e.target.value.toUpperCase())}
                  disabled={isLinking}
                  placeholder="MB-CG-781042"
                  className="h-11 font-mono font-black tracking-wider uppercase text-sm rounded-2xl bg-white"
                />
                <Button
                  onClick={() => handleVerifyAndLinkSenior(connectionCode)}
                  disabled={isLinking || !connectionCode.trim()}
                  className="h-11 px-4 rounded-2xl font-bold text-xs bg-primary text-white cursor-pointer disabled:opacity-50 min-w-[4.5rem]"
                >
                  {isLinking ? (
                    <span className="flex items-center gap-1 text-xs">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    </span>
                  ) : (
                    labels.linkBtn
                  )}
                </Button>
              </div>
            </div>

            {/* Demo Quick Code */}
            <button
              type="button"
              disabled={isLinking}
              onClick={() => {
                setConnectionCode("MB-CG-781042");
                handleVerifyAndLinkSenior("MB-CG-781042");
              }}
              className="w-full text-center text-xs text-primary hover:underline font-bold pt-1 cursor-pointer disabled:opacity-50"
            >
              {labels.useDemo}
            </button>
          </div>

          {/* Feedback alerts */}
          {linkingError && (
            <div className="p-3.5 rounded-2xl bg-destructive/15 border border-destructive/40 flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">{linkingError}</span>
            </div>
          )}

          {linkingSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-start gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">{linkingSuccess}</span>
            </div>
          )}

          {/* Continue Directly */}
          <div className="pt-2 border-t border-border">
            <Button
              variant="outline"
              disabled={isLinking}
              onClick={handleDirectSeniorContinue}
              className="w-full h-11 rounded-2xl text-xs font-bold cursor-pointer disabled:opacity-50 bg-white hover:bg-secondary"
            >
              {labels.continueDirect}
            </Button>
          </div>
        </div>

        {/* QR Scanner Modal */}
        <QRScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          store={store}
          seniorName={seniorName.trim() || store.profile.full_name || "Ramesh Sharma"}
          onScan={(scanned) => {
            setConnectionCode(scanned);
          }}
          onSuccess={() => {
            setIsScannerOpen(false);
            onAuthenticated("senior");
          }}
          expectedCodeHint={localStorage.getItem("mb_caregiver_unique_code") || "MB-CG-781042"}
          alreadyLinkedCode={localStorage.getItem("mb_linked_caregiver_code") || undefined}
        />
      </div>
    );
  }

  // ==========================================================================
  // SCREEN 4B: CAREGIVER / FAMILY SIGN IN (Responsive Desktop Split + Mobile)
  // ==========================================================================
  return (
    <div className="min-h-screen bg-[#F4F8FD] flex flex-col items-center justify-center p-3 sm:p-6 animate-in fade-in duration-300">
      <div className="w-full max-w-[440px] lg:max-w-[920px] rounded-3xl bg-white border border-[#DCE6F2] shadow-[0_14px_40px_rgba(15,36,62,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Desktop Left Visual Story Panel (hidden on mobile) */}
        <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-gradient-to-b from-[#EFF6FF] via-[#F4F8FD] to-[#E0F2FE] p-8 border-r border-[#E2EAF5]">
          <div className="space-y-4">
            <MemoryBondLogo variant="horizontal" size="sm" />
            <h2 className="text-3xl font-black text-[#0F243E] font-display leading-tight pt-2">
              Care, wherever you are.
            </h2>
            <p className="text-sm font-medium text-[#486581] leading-relaxed">
              Monitor daily routines, confirm medicines, and stay close to the people you love.
            </p>
          </div>
          <div className="pt-6">
            <div className="rounded-3xl overflow-hidden border-2 border-white shadow-lg aspect-[4/3] bg-white">
              <img
                src="/images/family/sunita.jpg"
                alt="Caregiver and family connection"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>
        </div>

        {/* Right Form Panel (Desktop) / Single Column (Mobile) */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden justify-center pb-1">
            <MemoryBondLogo variant="horizontal" size="sm" />
          </div>

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-black text-[#0F243E] font-display tracking-tight">
                {authMode === "signup" ? (t("signUp") || "Create account") : (t("roleCaregiver") || "Caregiver sign in")}
              </h2>
              <p className="text-xs sm:text-sm text-[#5B728D] font-medium mt-0.5">
                {t("manageAndAssistSenior") || "Manage care for the people you love."}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={lang}
                onChange={(e) => {
                  const next = e.target.value as any;
                  setLang(next);
                  store.updateProfile({ language: next });
                }}
                aria-label="Select language"
                className="h-9 px-2.5 rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] text-xs font-bold text-[#0F243E] cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setStage("role")}
                className="h-9 px-2.5 rounded-xl text-xs font-black text-[#1E6FD9] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
              >
                Switch role
              </button>
            </div>
          </div>

          {/* Mode switcher: Sign In vs Create Account */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F1F5F9] border border-[#E2EAF5] text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode("signin");
                setErrorMessage(null);
                setSuccessMessage(null);
                setShowLocalReset(false);
              }}
              className={`py-2.5 rounded-xl transition-all cursor-pointer ${
                authMode === "signin"
                  ? "bg-[#1E6FD9] text-white shadow-xs font-black"
                  : "text-[#5B728D] hover:text-[#0F243E]"
              }`}
            >
              {t("signIn") || "Sign in"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("signup");
                setErrorMessage(null);
                setSuccessMessage(null);
                setShowLocalReset(false);
              }}
              className={`py-2.5 rounded-xl transition-all cursor-pointer ${
                authMode === "signup"
                  ? "bg-[#1E6FD9] text-white shadow-xs font-black"
                  : "text-[#5B728D] hover:text-[#0F243E]"
              }`}
            >
              {t("signUp") || "Create account"}
            </button>
          </div>

        {/* Caregiver Form */}
        <form onSubmit={handleCaregiverAuth} className="space-y-3.5">
          {authMode === "signup" && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-[#1E293B]">{t("fullName") || "Full Name"}</Label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                <Input
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Sunita Sharma"
                  className="h-11 pl-10 rounded-xl text-sm font-semibold bg-[#F8FAFC] border-[#DCE6F2] focus:bg-white"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-[#1E293B]">{t("email") || "Email Address"}</Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="caregiver@family.org"
                className="h-11 pl-10 rounded-xl text-sm font-semibold bg-[#F8FAFC] border-[#DCE6F2] focus:bg-white"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-[#1E293B]">{t("password") || "Password"}</Label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <Input
                type={showPassword ? "text" : "password"}
                autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11 pl-10 pr-10 rounded-xl text-sm font-semibold bg-[#F8FAFC] border-[#DCE6F2] focus:bg-white"
                required
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F243E] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Confirm Password (sign-up mode only) */}
          {authMode === "signup" && (
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-[#1E293B]">{t("confirmPassword") || "Confirm Password"}</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                <Input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 pl-10 rounded-xl text-sm font-semibold bg-[#F8FAFC] border-[#DCE6F2] focus:bg-white"
                  required
                />
              </div>
            </div>
          )}

          {/* Forgot password (sign-in mode only) */}
          {authMode === "signin" && (
            <div className="text-right">
              <button
                type="button"
                disabled={isLoading}
                onClick={handleForgotPassword}
                className="text-[11px] font-bold text-primary hover:underline cursor-pointer disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>
          )}

          {/* Inline saved-account password reset when cloud reset is offline */}
          {showLocalReset && authMode === "signin" && (
            <div className="p-3 rounded-2xl bg-secondary/50 border border-border space-y-2">
              <Label className="text-xs font-bold">New Password (min 6 characters)</Label>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="h-10 rounded-xl text-sm bg-background"
                />
                <Button
                  type="button"
                  onClick={handleLocalPasswordReset}
                  className="h-10 rounded-xl px-4 font-bold text-xs shrink-0"
                >
                  Save Password
                </Button>
              </div>
            </div>
          )}

          {/* Feedback alerts */}
          {errorMessage && (
            <div className="p-3 rounded-2xl bg-destructive/15 border border-destructive/40 flex items-start gap-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-start gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">{successMessage}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 rounded-2xl font-black text-sm bg-primary hover:bg-primary/90 text-white shadow-md cursor-pointer"
          >
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : authMode === "signup" ? (
              t("createCaregiverAccount") || "Create Caregiver Account"
            ) : (
              t("signInCaregiverPortal") || "Sign In to Caregiver Portal"
            )}
          </Button>

          {/* Divider */}
          <div className="relative flex items-center gap-3 py-1">
            <div className="flex-1 h-px bg-border" />
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">or continue with</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          {/* Google OAuth Button */}
          <button
            type="button"
            disabled={isLoading || oauthLoadingProvider !== null}
            onClick={() => handleOAuthLogin("google")}
            className="w-full h-11 rounded-2xl border-2 border-[#E2EAF5] bg-white hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-all flex items-center justify-center gap-3 font-bold text-sm text-[#1A2B4B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
          >
            {oauthLoadingProvider === "google" ? (
              <span className="flex items-center gap-2 text-primary font-bold">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Connecting to Google...</span>
              </span>
            ) : (
              <>
                {/* Google SVG */}
                <svg width="18" height="18" viewBox="0 0 48 48" className="shrink-0">
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.96 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.16C6.51 42.62 14.62 48 24 48z"/>
                  <path fill="#FBBC05" d="M10.53 28.64A14.52 14.52 0 0 1 9.5 24c0-1.62.28-3.19.76-4.64l-7.98-6.16A23.93 23.93 0 0 0 0 24c0 3.77.9 7.34 2.5 10.48l8.03-5.84z"/>
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.89C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.5 13.52l8.03 6.16C12.43 13.72 17.74 9.5 24 9.5z"/>
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Facebook OAuth Button */}
          <button
            type="button"
            disabled={isLoading || oauthLoadingProvider !== null}
            onClick={() => handleOAuthLogin("facebook")}
            className="w-full h-11 rounded-2xl border-2 border-[#E2EAF5] bg-white hover:bg-[#F0F4FF] hover:border-[#CBD5E1] transition-all flex items-center justify-center gap-3 font-bold text-sm text-[#1A2B4B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
          >
            {oauthLoadingProvider === "facebook" ? (
              <span className="flex items-center gap-2 text-[#0062e0] font-bold">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Connecting to Facebook...</span>
              </span>
            ) : (
              <>
                {/* Facebook SVG */}
                <svg width="18" height="18" viewBox="0 0 48 48" className="shrink-0">
                  <linearGradient id="fb_grad" x1="6.228" x2="42.077" y1="4.896" y2="43.432" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#0062e0"/>
                    <stop offset="1" stopColor="#19afff"/>
                  </linearGradient>
                  <path fill="url(#fb_grad)" d="M42 24c0-9.941-8.059-18-18-18S6 14.059 6 24c0 8.984 6.576 16.422 15.18 17.78V29.25h-4.57V24h4.57v-3.968c0-4.508 2.685-6.996 6.794-6.996 1.969 0 4.028.351 4.028.351v4.429h-2.269c-2.236 0-2.931 1.387-2.931 2.81V24h4.993l-.798 5.25H26.8V41.78C35.424 40.422 42 32.984 42 24z"/>
                </svg>
                <span>Continue with Facebook</span>
              </>
            )}
          </button>

        </form>

          {/* 1-Click Instant Caregiver Demo Access */}
          <div className="pt-2 space-y-2.5">
            <Button
              type="button"
              onClick={handleDemoCaregiverLogin}
              variant="outline"
              className="w-full h-11 rounded-2xl font-black text-xs gap-2 border-[#BFDBFE] bg-[#EFF6FF]/60 text-[#1E40AF] cursor-pointer hover:bg-[#EFF6FF]"
            >
              <Sparkles className="h-4 w-4 text-[#1E6FD9]" />
              {t("oneClickCaregiverDemo") || "Explore caregiver demo"}
            </Button>
            <p className="text-center text-xs font-semibold text-[#5B728D]">
              {authMode === "signin" ? "New to Memory Bond? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === "signin" ? "signup" : "signin");
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setShowLocalReset(false);
                }}
                className="font-black text-[#1E6FD9] hover:underline cursor-pointer"
              >
                {authMode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

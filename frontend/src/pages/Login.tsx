import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, IconAlert, TextField, VerifyEmailForm } from "@shared/ui";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";
import { useAuth } from "../context/AuthContext";
import { getApiErrorCode, getApiErrorMessage } from "../services/apiClient";
import { resendVerification, verifyEmail } from "../services/verificationService";
import { clearPasswordChanged, wasPasswordChanged } from "../utils/passwordChangedNotice";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [passwordChanged] = useState(wasPasswordChanged);
  useEffect(clearPasswordChanged, []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    general?: string;
  }>({});

  function validate(): boolean {
    const errs: typeof errors = {};
    if (!email) {
      errs.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.email = "Please enter a valid email.";
    }
    if (!password) {
      errs.password = "Password is required.";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function signIn() {
    const currentUser = await login(email, password);
    navigate(currentUser.onboarding_completed ? "/dashboard" : "/onboarding");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    setErrors({});

    try {
      await signIn();
    } catch (err) {
      if (getApiErrorCode(err) === "AUTH_EMAIL_NOT_VERIFIED") {
        setVerifying(true);
        return;
      }
      setErrors({
        general: getApiErrorMessage(err, "Something went wrong. Please try again."),
      });
    } finally {
      setIsLoading(false);
    }
  }

  if (verifying) {
    return (
      <AuthLayout title="Confirm your email" echo="happy">
        <VerifyEmailForm
          email={email}
          onVerify={async (code) => {
            await verifyEmail(email, code);
            await signIn();
          }}
          onResend={() => resendVerification(email)}
          describeError={(err) => getApiErrorMessage(err, "Something went wrong. Please try again.")}
          onBack={() => setVerifying(false)}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Welcome Back"
      subtitle="Sign in to your Sentiora memory."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link to="/signup" className="font-semibold text-link hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      {passwordChanged && !errors.general ? (
        <p role="status" className="mb-5 rounded-btn bg-raised px-4 py-3 text-[15px] text-fg">
          Your password was changed. Sign in with the new one.
        </p>
      ) : null}
      {errors.general && (
        <p
          role="alert"
          className="mb-5 flex items-start gap-2 rounded-btn bg-accent-soft px-4 py-3 text-[15px] text-accent-soft-fg"
        >
          <IconAlert size={18} className="mt-0.5 shrink-0" />
          {errors.general}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="login-email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />

        <div>
          <PasswordField
            id="login-password"
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <div className="mt-1 flex justify-end">
            <Link
              to="/forgot-password"
              className="inline-flex min-h-touch items-center text-[15px] text-link hover:underline"
            >
              Forgot your password?
            </Link>
          </div>
        </div>

        <Button
          id="login-submit-btn"
          type="submit"
          size="lg"
          fullWidth
          loading={isLoading}
        >
          {isLoading ? "Signing in" : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}

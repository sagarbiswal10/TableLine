import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { mapFirebaseError } from '../../utils/errorMapper';
import { validateRegisterForm, type ValidationErrors } from '../../utils/validators';
import { BrandMark } from '../../components/common/BrandMark';
import { Button, Card, Input, Loader } from '../../components/ui';

export function RegisterPage() {
  const { user, authLoading, register, loginGoogle } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  if (authLoading) {
    return <Loader fullScreen label="Loading authentication…" />;
  }

  if (user) {
    return <Navigate to={ROUTES.ONBOARDING} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors = validateRegisterForm(name, email, password, confirmPassword);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await register(name, email, password);
      toast.success(
        'Account created',
        'Verify your email inbox, then set up your restaurant workspace.'
      );
      navigate(ROUTES.ONBOARDING, { replace: true });
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setFormError(mapped.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      await loginGoogle();
      toast.success('Account ready', 'Set up your restaurant profile to get started.');
      navigate(ROUTES.ONBOARDING, { replace: true });
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setFormError(mapped.message);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md mx-auto">
        <div className="flex justify-center mb-8">
          <BrandMark to={ROUTES.HOME} />
        </div>

        <Card padding="lg">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600">
              Register as a restaurant owner to set up your digital menu workspace.
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/70 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="Full name"
              type="text"
              name="name"
              autoComplete="name"
              placeholder="Aarav Mehta"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
              }}
              error={fieldErrors.name}
              required
            />

            <Input
              label="Work email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="owner@restaurant.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
              }}
              error={fieldErrors.email}
              required
            />

            <Input
              label="Password"
              type="password"
              name="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
              error={fieldErrors.password}
              required
            />

            <Input
              label="Confirm password"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }
              }}
              error={fieldErrors.confirmPassword}
              required
            />

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
              disabled={googleSubmitting}
            >
              Create account
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-zinc-200" aria-hidden="true" />
            <span className="text-xs text-zinc-500">or</span>
            <span className="h-px flex-1 bg-zinc-200" aria-hidden="true" />
          </div>

          <Button
            type="button"
            variant="secondary"
            fullWidth
            onClick={handleGoogleSignUp}
            loading={googleSubmitting}
            disabled={submitting}
          >
            Continue with Google
          </Button>

          <p className="mt-6 text-center text-sm text-zinc-600">
            Already have an account?{' '}
            <Link
              to={ROUTES.LOGIN}
              className="font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { mapFirebaseError } from '../../utils/errorMapper';
import { validateLoginForm, type ValidationErrors } from '../../utils/validators';
import { BrandMark } from '../../components/common/BrandMark';
import { Button, Card, Input, Loader } from '../../components/ui';

interface LocationState {
  from?: { pathname: string; search?: string };
}

export function LoginPage() {
  const { user, authLoading, login, loginGoogle } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const state = location.state as LocationState | null;
  const redirectPath = state?.from
    ? `${state.from.pathname}${state.from.search ?? ''}`
    : ROUTES.ADMIN;

  if (authLoading) {
    return <Loader fullScreen label="Loading authentication…" />;
  }

  if (user) {
    return <Navigate to={redirectPath} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const errors = validateLoginForm(email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await login(email, password);
      toast.success('Welcome back', 'Signed in to your restaurant workspace.');
      navigate(redirectPath, { replace: true });
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setFormError(mapped.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      await loginGoogle();
      toast.success('Signed in with Google', 'Opening your restaurant workspace.');
      navigate(redirectPath, { replace: true });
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
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Sign in</h1>
            <p className="mt-1.5 text-sm text-zinc-600">
              Access your restaurant admin dashboard and kitchen display.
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
              label="Email address"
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
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
              error={fieldErrors.password}
              required
            />

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
              disabled={googleSubmitting}
            >
              Sign in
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
            onClick={handleGoogleSignIn}
            loading={googleSubmitting}
            disabled={submitting}
          >
            Continue with Google
          </Button>

          <p className="mt-6 text-center text-sm text-zinc-600">
            New to Tableline?{' '}
            <Link
              to={ROUTES.REGISTER}
              className="font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}

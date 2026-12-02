import { useState } from 'react';
import { MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { mapFirebaseError } from '../../utils/errorMapper';
import { Button, Card } from '../ui';

export function VerificationNotice() {
  const { user, sendVerification, refreshUserStatus } = useAuth();
  const toast = useToast();
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);

  if (!user || user.emailVerified) return null;

  const handleResend = async () => {
    setResending(true);
    try {
      await sendVerification();
      toast.success('Verification email sent', `Check your inbox at ${user.email}.`);
    } catch (err) {
      const mapped = mapFirebaseError(err);
      toast.error(mapped.title, mapped.message);
    } finally {
      setResending(false);
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      const verified = await refreshUserStatus();
      if (verified) {
        toast.success('Email verified', 'You can now create and manage your restaurant workspace.');
      } else {
        toast.info(
          'Not verified yet',
          'Open the verification link sent to your email inbox, then check again.'
        );
      }
    } catch (err) {
      const mapped = mapFirebaseError(err);
      toast.error(mapped.title, mapped.message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <Card className="border-amber-200 bg-amber-50/50">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-800 shrink-0">
            <MailCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Verify your email address</h2>
            <p className="mt-1 text-sm text-zinc-600 leading-relaxed">
              We sent a verification link to <span className="font-medium text-zinc-900">{user.email}</span>.
              Verify your email to create a restaurant and save changes securely.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button variant="secondary" size="sm" onClick={handleResend} loading={resending}>
            Resend link
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleCheck}
            loading={checking}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            I verified my email
          </Button>
        </div>
      </div>
    </Card>
  );
}

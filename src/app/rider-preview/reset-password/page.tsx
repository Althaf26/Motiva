import EmailForm from '@/rider/auth/EmailForm';

export const metadata = { referrer: 'no-referrer' };

export default function Page() {
  return <EmailForm page="reset-password" />;
}

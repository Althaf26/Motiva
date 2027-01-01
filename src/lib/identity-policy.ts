const minutes = { claim: 30, email: 30, google: 5, otp: 5 };

export function claimExpiry(now: Date, purpose: keyof typeof minutes, parent?: Date) {
  const expires = +now + minutes[purpose] * 60_000;
  return new Date(parent ? Math.min(expires, +parent) : expires);
}

export function googleMailboxIsAuthoritative(profile: { email: string; hd?: string }) {
  return profile.email.endsWith('@gmail.com') || !!profile.hd;
}

'use server';

import { signIn } from '@/lib/auth/config';
import { AuthError } from 'next-auth';

export async function registerAndLoginAction(formData: FormData): Promise<{ error: string; fieldErrors?: Record<string, string[]> } | void> {
  const name = formData.get('name') as string;
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  // Register via internal API call
  const baseUrl = process.env.NEXTAUTH_URL || process.env.APP_URL || 'http://localhost:3000';
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });

  const data = await res.json();

  if (!res.ok) {
    return {
      error: data.error ?? 'Registration failed',
      fieldErrors: data.details,
    };
  }

  // Auto sign-in via server action (sets cookies properly)
  try {
    await signIn('credentials', {
      email,
      password,
      redirectTo: '/dashboard',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: 'Account created but sign-in failed. Please log in manually.' };
    }
    throw error;
  }
}

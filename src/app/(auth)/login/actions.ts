'use server';

import { signIn } from '@/lib/auth/config';
import { AuthError } from 'next-auth';

export async function loginAction(formData: FormData): Promise<{ error: string } | void> {
  try {
    await signIn('credentials', {
      email: formData.get('email') as string,
      password: formData.get('password') as string,
      redirectTo: (formData.get('callbackUrl') as string) || '/dashboard',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: 'Invalid email or password' };
    }
    throw error; // re-throw NEXT_REDIRECT and other non-auth errors
  }
}

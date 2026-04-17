import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getUsageSummary } from '@/lib/billing/usage';

export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const summary = await getUsageSummary(session.user.id);

    return NextResponse.json(summary);
  } catch (error) {
    console.error('Usage fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch usage data' },
      { status: 500 }
    );
  }
}

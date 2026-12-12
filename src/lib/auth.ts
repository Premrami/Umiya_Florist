import 'server-only';
import { ZodError } from 'zod';
import { supabase } from './supabase/server';
import { can } from './business';
export async function authorize(permission?: string) {
  const db = await supabase();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error && (error.status === 0 || error.status === 429 || (error.status ?? 0) >= 500))
    throw new Error('AUTH_UNAVAILABLE');
  if (error || !user) throw new Error('UNAUTHORIZED');
  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('id,role,display_name')
    .eq('id', user.id)
    .eq('active', true)
    .single();
  if (profileError && profileError.code !== 'PGRST116') throw new Error('AUTH_UNAVAILABLE');
  if (!profile || (permission && !can(profile.role, permission))) throw new Error('FORBIDDEN');
  return { db, user, profile };
}
export function apiError(error: unknown) {
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const field = issue?.path.join('.') || '';
    return Response.json(
      {
        error: `Please check ${field.replaceAll('.', ' ') || 'the submitted details'}. ${issue?.message ?? ''}`,
        field,
      },
      { status: 400 },
    );
  }
  const m = error instanceof Error ? error.message : '';
  const status =
    m === 'UNAUTHORIZED'
      ? 401
      : m === 'FORBIDDEN'
        ? 403
        : m.includes('configured') || m === 'AUTH_UNAVAILABLE'
          ? 503
          : 400;
  return Response.json(
    {
      error:
        status === 503
          ? m === 'AUTH_UNAVAILABLE'
            ? 'The sign-in service is temporarily unavailable. Please retry.'
            : m
          : status === 401
            ? 'Please sign in'
            : status === 403
              ? 'Permission denied'
              : 'Request failed. Check the submitted data and record state.',
    },
    { status },
  );
}

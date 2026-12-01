import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { assertNotCollaborator } from '@/lib/workspaceGuard';
import { getPlanLimits } from '@/lib/plans';
import { getUserPlan } from '@/lib/privileged';
import { supabaseServer } from '@/lib/supabase';
import { getVisibleTcUserIds } from '@/lib/team';
import { mergeUserMetadata } from '@/lib/userMetadata';
import { cleanDealWorkflow } from '@/lib/dealWorkflow';
import { BASELINE_TEMPLATE_ID } from '@/lib/checklistTemplates';

/**
 * The caller's deal types and checklist rules ("Short Sale in TX uses my Short Sale checklist"). Stored in their own account
 * preferences, so every query is the caller's own. Custom types are open to everyone; rules that pick a custom checklist need the
 * plan that can have custom checklists.
 */
export async function GET(request: NextRequest) {
  try {
    const { user } = await getUserFromRequest(request);
    const { customChecklists } = getPlanLimits(getUserPlan(user));
    return NextResponse.json({ ...cleanDealWorkflow((user.user_metadata as Record<string, unknown> | undefined)?.deal_workflow), rulesAllowed: customChecklists });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Error reading deal workflow:', error);
    return NextResponse.json({ error: 'Failed to load' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { user } = await getUserFromRequest(request);
    assertNotCollaborator(user);
    const { customChecklists } = getPlanLimits(getUserPlan(user));
    const body = await request.json().catch(() => ({}));
    const next = cleanDealWorkflow(body);

    if (!customChecklists && next.rules.length > 0) {
      return NextResponse.json({ error: 'Checklist rules are a Pro and Team plan feature.', code: 'plan_feature_locked' }, { status: 403 });
    }

    // Every checklist a rule points at has to be the baseline or one this person can see.
    const ids = [...new Set(next.rules.map((r) => r.templateId).filter((id) => id !== BASELINE_TEMPLATE_ID))];
    if (ids.length > 0) {
      const visible = await getVisibleTcUserIds(user.id);
      const { data } = await supabaseServer.from('checklist_templates').select('id, tc_user_id').in('id', ids);
      const ok = new Set((data || []).filter((t) => visible.includes(t.tc_user_id as string)).map((t) => t.id as string));
      if (ids.some((id) => !ok.has(id))) return NextResponse.json({ error: 'One of the checklists no longer exists.' }, { status: 400 });
    }

    await mergeUserMetadata(user.id, { deal_workflow: next });
    return NextResponse.json({ ...next, rulesAllowed: customChecklists });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Error saving deal workflow:', error);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}

import { isApprovedManagedCoordinator } from '@/lib/managed/coordinatorGate';
import { applyRequiredStepsToNewFile } from '@/lib/brokerageRequiredSteps';
import { coordinatedListingIds } from '@/lib/listingCoordinators';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { assertTrialActive, TrialExpiredError } from '@/lib/trial';
import { isCollaboratorOnly } from '@/lib/agentPortal';
import { getVisibleTcUserIds } from '@/lib/team';
import { logAudit } from '@/lib/audit';
import { queueBrokerageNewFile } from '@/lib/notifications';
import { autoAddContact } from '@/lib/contactsAuto';
import { queueListingCalendarSync } from '@/lib/calendarSync';
import { getAgentListingRows } from '@/lib/agentListings';
import { hasAgentRole } from '@/lib/privileged';
import { sendListingPortalInvite } from '@/lib/agentInvite';
import { findOpenListingDuplicate } from '@/lib/duplicates';
import { logListingActivity, cleanMoney, cleanTemplateName, cleanText, dueFromOffset, isIsoDate, loadTemplateSteps } from '@/lib/listings';

function fail(error: unknown, what: string) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof TrialExpiredError) return NextResponse.json({ error: error.message, code: 'trial_expired' }, { status: error.status });
  console.error(`Error ${what} listings:`, error);
  return NextResponse.json({ error: `Failed to ${what} listings` }, { status: 500 });
}

// GET: every listing this TC (and their team) can see, with checklist progress and open offers.
export async function GET(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    if (isCollaboratorOnly(user)) throw new AuthError('Not available', 403);
    const visible = await getVisibleTcUserIds(user.id);
    let q = supabaseServer.from('listings').select('*').order('created_at', { ascending: false }).limit(500);
    if (!isAdmin) q = q.in('tc_user_id', visible);
    const { data: own, error } = await q;
    if (error) throw error;
    // An agent with a workspace also sees the listings their coordinator shared with them, in the same list.
    let listings = own || [];
    const sharedIds = new Set<string>();
    if (!isAdmin && hasAgentRole(user)) {
      const have = new Set(listings.map((l) => l.id as string));
      for (const l of await getAgentListingRows(user.email)) {
        if (!have.has(l.id as string)) {
          listings = [...listings, l];
          sharedIds.add(l.id as string);
        }
      }
    }
    // A coordinator also sees the listings agents invited them onto.
    const coordinatedSet = new Set<string>();
    if (!isAdmin && !hasAgentRole(user)) {
      const have = new Set(listings.map((l) => l.id as string));
      const wanted = (await coordinatedListingIds(user.id)).filter((x) => !have.has(x));
      if (wanted.length) {
        const { data: extra } = await supabaseServer.from('listings').select('*').in('id', wanted);
        for (const l of extra || []) {
          listings = [...listings, l];
          coordinatedSet.add(l.id as string);
        }
      }
    }
    const ids = (listings || []).map((l) => l.id as string);
    const agentIds = [...new Set((listings || []).map((l) => l.agent_id as string | null).filter(Boolean) as string[])];

    const [{ data: tasks }, { data: offers }, { data: agents }] = await Promise.all([
      ids.length ? supabaseServer.from('listing_tasks').select('listing_id, completed, due_date').in('listing_id', ids).limit(20000) : Promise.resolve({ data: [] }),
      ids.length ? supabaseServer.from('listing_offers').select('listing_id, status').in('listing_id', ids).limit(5000) : Promise.resolve({ data: [] }),
      agentIds.length ? supabaseServer.from('agents').select('id, name').in('id', agentIds) : Promise.resolve({ data: [] }),
    ]);

    const today = new Date().toISOString().slice(0, 10);
    const agentName = new Map((agents || []).map((a) => [a.id as string, a.name as string]));
    const result = (listings || []).map((l) => {
      const mine = (tasks || []).filter((t) => t.listing_id === l.id);
      const open = mine.filter((t) => !t.completed);
      const dueDates = open.map((t) => t.due_date as string | null).filter(Boolean) as string[];
      return {
        ...l,
        shared: sharedIds.has(l.id as string),
        coordinated: coordinatedSet.has(l.id as string),
        agent_name: l.agent_id ? agentName.get(l.agent_id as string) || null : null,
        tasks_total: mine.length,
        tasks_done: mine.length - open.length,
        overdue_count: dueDates.filter((d) => d < today).length,
        next_due_date: dueDates.sort()[0] || null,
        open_offers: (offers || []).filter((o) => o.listing_id === l.id && (o.status === 'received' || o.status === 'countered')).length,
      };
    });
    return NextResponse.json(result);
  } catch (error) {
    return fail(error, 'load');
  }
}

// POST: create a listing with its starter checklist (this TC's saved template, else Relay's).
export async function POST(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    if (isCollaboratorOnly(user)) throw new AuthError('Not available', 403);
    if (await isApprovedManagedCoordinator(user.id)) throw new AuthError('On RelayManaged, coordinators receive files. Run your own deals on relaytc.com.', 403);
    await assertTrialActive(user);
    const body = await request.json().catch(() => ({}));

    const address = cleanText(body.propertyAddress, 300);
    if (!address) return NextResponse.json({ error: 'Property address is required' }, { status: 400 });
    const planned = isIsoDate(body.plannedListDate) ? body.plannedListDate : null;
    const expiration = isIsoDate(body.expirationDate) ? body.expirationDate : null;
    const sellerEmail = cleanText(body.sellerEmail, 254)?.toLowerCase() ?? null;

    let agentId: string | null = null;
    if (typeof body.agentId === 'string' && body.agentId) {
      const visible = await getVisibleTcUserIds(user.id);
      const { data: agent } = await supabaseServer.from('agents').select('id, tc_user_id').eq('id', body.agentId).maybeSingle();
      if (!agent || (!isAdmin && !visible.includes(agent.tc_user_id as string))) {
        return NextResponse.json({ error: 'Agent not found or does not belong to you' }, { status: 403 });
      }
      agentId = agent.id as string;
    }

    // The same property already being listed? Stop unless the coordinator confirmed it is intended.
    if (body.allowDuplicate !== true) {
      const dup = await findOpenListingDuplicate(await getVisibleTcUserIds(user.id), address);
      if (dup) {
        return NextResponse.json(
          { error: `There is already an open listing for ${dup.label}.`, code: 'duplicate_listing', existing: { id: dup.id, label: dup.label } },
          { status: 409 }
        );
      }
    }

    const { data: listing, error } = await supabaseServer
      .from('listings')
      .insert({
        tc_user_id: user.id,
        agent_id: agentId,
        property_address: address,
        seller_name: cleanText(body.sellerName, 200),
        seller_email: sellerEmail,
        seller_phone: cleanText(body.sellerPhone, 40),
        list_price: cleanMoney(body.listPrice),
        planned_list_date: planned,
        expiration_date: expiration,
        mls_number: cleanText(body.mlsNumber, 60),
        notes: cleanText(body.notes, 4000),
        status: 'preparing',
      })
      .select('*')
      .single();
    if (error) throw error;
    // The agent's dashboard announces a listing they were added to once (add-listing-agent-notice.sql; ignored until it is run).
    if (agentId) await supabaseServer.from('listings').update({ agent_notice_seen: false }).eq('id', listing.id);

    const steps = await loadTemplateSteps(user.id, cleanTemplateName(body.templateName));
    const rows = steps.map((s, i) => ({
      listing_id: listing.id,
      name: s.name,
      offset_days: s.offsetDays,
      due_date: dueFromOffset(planned, s.offsetDays),
      sort_order: i,
    }));
    if (rows.length) {
      const { error: tErr } = await supabaseServer.from('listing_tasks').insert(rows);
      if (tErr) throw tErr;
    }
    // A brokerage's required steps are added to its agents' new listings (a no-op for everyone else).
    await applyRequiredStepsToNewFile('listing', listing.id as string, user.id, planned);

    // Everyone on the listing: the seller first, then anyone else (e.g. found by reading the agreement).
    const people: { role: string | null; name: string | null; email: string | null; phone: string | null }[] = [];
    if (listing.seller_name || listing.seller_email) {
      people.push({ role: 'Seller', name: listing.seller_name, email: listing.seller_email, phone: listing.seller_phone });
    }
    const extra: unknown[] = Array.isArray(body.contacts) ? body.contacts.slice(0, 30) : [];
    for (const raw of extra) {
      const c = (raw || {}) as Record<string, unknown>;
      const person = {
        role: cleanText(c.role, 60),
        name: cleanText(c.name, 200),
        email: cleanText(c.email, 254)?.toLowerCase() ?? null,
        phone: cleanText(c.phone, 40),
      };
      if (!person.name && !person.email) continue;
      // The seller above already covers the same person.
      if (people.some((p) => (p.email && p.email === person.email) || (p.name && person.name && p.name.toLowerCase() === person.name.toLowerCase()))) continue;
      people.push(person);
    }
    if (people.length > 0) {
      await supabaseServer.from('listing_contacts').insert(people.map((p, i) => ({ ...p, listing_id: listing.id, position: i })));
      for (const p of people) await autoAddContact(user.id, p);
    }

    await logListingActivity(listing.id as string, user, 'Listing created');
    queueListingCalendarSync(listing.id as string);
    await logAudit(request, user, 'listing.create', { entityType: 'listing', entityId: listing.id });
    queueBrokerageNewFile({ kind: 'listing', id: listing.id as string, agentUserId: user.id, address, actorUserId: user.id });

    // The agent gets a portal login only when the coordinator ticks it (inviteAgent: true); otherwise access is chosen on the Agents page.
    // Skipped quietly when there is no agent, no email or sharing is off; the listing page shows the state.
    const agentInvite = body.inviteAgent !== true ? 'skipped' : agentId ? await sendListingPortalInvite({ listing, user, appUrl: request.nextUrl.origin }) : 'no_agent';
    return NextResponse.json({ ...listing, agentInvite }, { status: 201 });
  } catch (error) {
    return fail(error, 'create');
  }
}

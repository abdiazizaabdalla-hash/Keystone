// Pure part of the Slack connection (no database, no network): the sign-in URL, the chosen settings, and the message text.

export const SLACK_SCOPES = ['chat:write', 'chat:write.public', 'channels:read'] as const;

/** What a user can switch on. Each is an event Relay already records; the label is what they see. */
export const SLACK_EVENT_CHOICES = [
  { id: 'contract_uploaded', label: 'A new file opens (contract uploaded)' },
  { id: 'document_added', label: 'A document is added' },
  { id: 'date_changed', label: 'Acceptance or closing date changes' },
  { id: 'task_completed', label: 'A checklist step is completed' },
  { id: 'deal_closed', label: 'A deal closes' },
] as const;
export type SlackEventId = (typeof SLACK_EVENT_CHOICES)[number]['id'];

export interface SlackConfig {
  channelId: string | null;
  channelName: string | null;
  events: SlackEventId[];
}

export function buildSlackAuthUrl(clientId: string, redirectUri: string, state: string): string {
  const p = new URLSearchParams({ client_id: clientId, scope: SLACK_SCOPES.join(','), redirect_uri: redirectUri, state });
  return `https://slack.com/oauth/v2/authorize?${p.toString()}`;
}

/** Cleans what the browser sends before it is saved. Unknown events are dropped; a channel needs both id and name. */
export function cleanSlackConfig(raw: unknown): SlackConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ids = SLACK_EVENT_CHOICES.map((c) => c.id as string);
  const events = Array.isArray(r.events) ? ([...new Set(r.events.filter((e): e is string => typeof e === 'string' && ids.includes(e)))] as SlackEventId[]) : [];
  const channelId = typeof r.channelId === 'string' && /^[A-Z0-9]{6,20}$/.test(r.channelId) ? r.channelId : null;
  const channelName = channelId && typeof r.channelName === 'string' ? r.channelName.replace(/[^\w\- ]/g, '').slice(0, 80) : null;
  return { channelId: channelName ? channelId : null, channelName: channelId ? channelName : null, events };
}

/** Slack reads &, < and > as markup, so an address or step name must not carry them through. */
export function slackEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface SlackEventContext {
  address: string;
  payload: Record<string, unknown>;
}

/** The message posted for an event, or null when this event is not one Slack posts. Pure. */
export function slackMessageFor(type: string, ctx: SlackEventContext): string | null {
  const where = slackEscape(ctx.address || 'a deal');
  const str = (v: unknown) => (typeof v === 'string' ? slackEscape(v.slice(0, 120)) : '');
  switch (type) {
    case 'contract_uploaded':
      return `:file_folder: New file opened: *${where}*. A contract was uploaded.`;
    case 'document_added':
      return `:page_facing_up: A document was added to *${where}*.`;
    case 'date_changed': {
      const closing = str(ctx.payload.closingDate);
      const accepted = str(ctx.payload.acceptanceDate);
      const bits = [accepted && `acceptance ${accepted}`, closing && `closing ${closing}`].filter(Boolean).join(', ');
      return `:calendar: Dates updated for *${where}*${bits ? `: ${bits}` : ''}.`;
    }
    case 'task_completed': {
      const name = str(ctx.payload.name);
      return name ? `:white_check_mark: Done: ${name} (*${where}*).` : null;
    }
    case 'deal_closed':
      return `:tada: Closed: *${where}*.`;
    case 'test':
      return ':wave: This is a test from Relay. Deal updates will appear here.';
    default:
      return null;
  }
}

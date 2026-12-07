export type LeadKind = 'consultation' | 'coordinator';

export interface FieldDef { name: string; label: string; type?: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'number' | 'url' | 'states' | 'multi'; required?: boolean; options?: string[]; placeholder?: string; max?: number; }

export const US_STATES: { code: string; name: string }[] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'],
  ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'],
  ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'],
  ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
].map(([code, name]) => ({ code, name }));

export const ALL_TYPES = 'All types';
export const TXN_TYPES = [ALL_TYPES, 'Resale', 'New build', 'Listing', 'Buyer-side', 'Seller-side', 'Leasing / rentals', 'Commercial', 'Land', 'Short sale / REO', 'Relocation'];

export const CONSULT_ROLES = [
  { value: 'brokerage', label: 'A brokerage' },
  { value: 'agent', label: 'An individual agent' },
  { value: 'coordinator', label: 'A transaction coordinator' },
  { value: 'other', label: 'Another real estate professional' },
];

export const CONSULT_FIELDS: FieldDef[] = [
  { name: 'name', label: 'Full name', required: true },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'phone', label: 'Phone (optional)', type: 'tel' },
  { name: 'company', label: 'Brokerage or company (optional)' },
  { name: 'agents', label: 'Approximate number of agents (brokerages)', type: 'number', max: 100000 },
  { name: 'message', label: 'What are you looking for?', type: 'textarea', required: true },
];

export const COORD_FIELDS: FieldDef[] = [
  { name: 'name', label: 'Full name', required: true },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'phone', label: 'Phone', type: 'tel', required: true },
  { name: 'business', label: 'Business name (optional)' },
  { name: 'businessWebsite', label: 'Link to your business website', type: 'url', required: true, placeholder: 'https://yourbusiness.com' },
  { name: 'years', label: 'Years of transaction coordination experience', type: 'number', required: true, placeholder: 'e.g. 6', max: 80 },
  { name: 'monthly', label: 'Transactions you typically manage each month', type: 'number', required: true, max: 10000 },
  { name: 'capacity', label: 'Additional transactions you could take each month', type: 'number', required: true, max: 10000 },
  { name: 'states', label: 'States served', type: 'states', required: true },
  { name: 'types', label: 'Transaction types handled (optional)', type: 'multi', options: TXN_TYPES },
  { name: 'software', label: 'Software you currently use' },
  { name: 'independent', label: 'Do you operate independently?', type: 'select', options: ['Yes, fully independent', 'Part of a team or company', 'Employed by a brokerage'], required: true },
  { name: 'experience', label: 'Short description of your experience', type: 'textarea', required: true },
];

/** Server-side validation, shared with the form so both agree. Returns an error per field. */
export function validate(kind: LeadKind, data: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  const fields = kind === 'coordinator' ? COORD_FIELDS : CONSULT_FIELDS;
  for (const f of fields) {
    const v = typeof data[f.name] === 'string' ? (data[f.name] as string).trim() : '';
    if (f.required && !v) errors[f.name] = 'Required';
    else if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.name] = 'Enter a valid email';
    else if (v && f.type === 'number' && !(Number(v) >= 0 && Number(v) <= (f.max ?? 60))) errors[f.name] = 'Enter a number';
    else if (v && f.type === 'url' && !/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(v)) errors[f.name] = 'Enter a valid website, like https://yourbusiness.com';
    else if (v && f.type === 'states' && !v.split(',').map((x) => x.trim()).every((x) => US_STATES.some((st) => st.code === x))) errors[f.name] = 'Choose states from the list';
    else if (v && f.type === 'multi' && f.options && !v.split(',').map((x) => x.trim()).every((x) => f.options!.includes(x))) errors[f.name] = 'Choose from the list';
    else if (v && f.type === 'select' && f.options && !f.options.includes(v)) errors[f.name] = 'Choose an option';
    else if (v.length > 3000) errors[f.name] = 'Too long';
  }
  if (kind === 'consultation' && !CONSULT_ROLES.some((r) => r.value === data.role)) errors.role = 'Choose one';
  return errors;
}

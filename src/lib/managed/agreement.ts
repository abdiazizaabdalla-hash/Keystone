// The independent coordinator agreement a licensed coordinator signs before they can receive files.
// TO SWAP IN COUNSEL'S VERSION: replace KEY_TERMS and SECTIONS below and change AGREEMENT_VERSION. Everyone who signed an older version
// is asked to sign the new one the next time they switch on "Start receiving files" or accept an offer. Nothing else needs to change.
export const AGREEMENT_VERSION = '2026-12-09-licensed';
export const AGREEMENT_TITLE = 'Independent Coordinator Agreement';
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || 'RelayManaged';

export const KEY_TERMS: Array<[string, string]> = [
  ['Who this is for', 'Licensed real estate professionals only: an active licence in good standing in at least one US state.'],
  ['What you do', 'Coordinate the paperwork, deadlines and communication on real estate files we offer you. You do not negotiate, advise on price or show property.'],
  ['What you are paid', 'At least $190 for every transaction that closes, and $90 for every listing that closes. Each offer shows the exact amount, and it is fixed when you accept.'],
  ['When you are paid', 'Only when a file closes, automatically, within 24 hours of confirmed closing. No partial payments, and nothing is owed on a file that cancels. Where your state requires it, we pay your sponsoring broker instead.'],
  ['Your licence', 'Keep it active, give us your licence state and number, and tell us within 2 business days if it changes. Where your state requires it, your sponsoring broker must allow this work in writing.'],
  ['Your status', 'You are an independent contractor. You choose your hours, can decline any offer, and handle your own taxes.'],
  ['What we ask of you', 'Keep client information confidential. For 24 months after your last file with a client we introduced you to, do not take that client\'s work outside RelayManaged. Clients you already had are not covered. State law may limit this.'],
  ['Insurance', 'E&O insurance is not required today. We will ask if you have it, and may require it later with 30 days notice.'],
];

export interface AgreementSection { heading: string; paras: string[] }
export const SECTIONS: AgreementSection[] = [
  { heading: 'Parties', paras: [`This Agreement is between ${COMPANY} ("RelayManaged," "we") and the licensed real estate professional, or the business of one, that accepts it electronically ("Coordinator," "you"). It takes effect when you sign.`] },
  { heading: '1. Independent contractor', paras: [
    'You are an independent contractor. Nothing here makes you an employee, partner, joint venturer or agent of RelayManaged.',
    'You decide when, where and how you work, within the deadlines of each file. You provide your own equipment and software other than the RelayManaged platform. You may decline any offer and may work for others, including other coordination companies, subject to Section 6.',
    'You are responsible for your own taxes, business licences and insurance. We report payments to you as the law requires, and you give us the tax information we ask for. We provide no benefits.',
  ] },
  { heading: '2. Licence and eligibility', paras: [
    'This Agreement is for licensed real estate professionals only. You confirm you hold an active real estate licence (salesperson, associate broker or broker) in good standing in at least one US state, and you give us the state and licence number when you sign. We may verify it with the licensing authority.',
    'Keep your licence active. Tell us within 2 business days if it expires, lapses, is suspended, revoked or restricted, or if you are disciplined. We may pause your account while we look into it.',
    'Where your licence law requires it, you confirm your sponsoring broker has authorised you in writing to do this work and to be paid for it, and you will give us a copy on request. You are responsible for following your own licence law, including any rules on who may pay you.',
    'If the law of a state where you are licensed requires payment for this work to go through your sponsoring broker, tell us and we will pay your sponsoring broker instead, on the same terms.',
    'The services under this Agreement are administrative coordination. You will not act as a licensee for any party, or perform brokerage activity, through this Agreement, and nothing here makes RelayManaged a brokerage or a party to any listing, buyer or representation agreement. Do not take a file where doing so would breach your licence or the law of the state where the property is located.',
  ] },
  { heading: '3. Services and limits', paras: [
    'You provide administrative coordination for files you accept: tracking deadlines, collecting and organising documents, communicating status, updating checklists and keeping the platform record accurate.',
    'You will not negotiate terms or price, advise a party on legal, tax or financial matters, give an opinion on value, show property, or do anything else that is not administrative work. You are responsible for knowing the rules of the state where the property is located, including where attorneys handle contracts or closings.',
    'You will not hold, receive or direct money belonging to a party to a file, and you will never change wiring instructions. Report any request to do so to us at once.',
  ] },
  { heading: '4. Offers', paras: [
    'We offer files by state and deal type through the platform and by email. An offer stays open for 24 hours; after that it may go to another coordinator.',
    'When you accept an offer, you agree to work that file through to closing or until we or the client end it, and the payout on the offer is fixed for that file. We do not promise any number of offers.',
    'Follow the service standards: accept or decline within 24 hours; introduce yourself to the client and confirm key dates within 1 business day of accepting; update the checklist and answer messages within 1 business day; flag any deadline at risk at least 2 days ahead; keep documents and messages in the platform; confirm closing promptly; keep your availability and monthly capacity up to date.',
  ] },
  { heading: '5. Payment', paras: [
    'We pay you the payout stated on each offer you accept. It is never less than $190 for a transaction that closes, and is the stated listing payout (currently $90) for a listing that closes. It can be higher.',
    'Payment is earned only on closing. There are no partial, milestone or hourly payments. A file closes when you confirm the closing on the platform and the client confirms it; if the client does not respond, it is treated as closed 5 business days after you confirm.',
    'We release the payout automatically through our payment provider within 24 hours of closing. You must keep a payment account connected and verified to receive it, and we may hold a payout until you do. Section 2 and Section 13 may change who is paid.',
    'If a file is cancelled, expires or is terminated before closing, no payout is owed. If a file is disputed, or a client raises a concern about your work, we may hold the payout until it is resolved in good faith. If we pay you in error, you return the overpayment and we may deduct it from later payouts.',
    'We may change the $190 transaction minimum and the $90 listing payout for new offers on 30 days written notice. A change never applies to a file you have already accepted.',
  ] },
  { heading: '6. Introduced clients (24 months)', paras: [
    'RelayManaged finds and pays to bring clients to the platform. For 24 months after the last file you worked for a client you first worked with through the platform, you will not provide coordination services to that client outside the platform in a way that avoids the fees clients pay RelayManaged.',
    'This does not cover clients you worked with before you signed, a client who contacts you with no introduction through the platform, or work on a file that was not offered through the platform and that you are not diverting from it. You may always work for other companies and clients, and for yourself, outside this Section.',
    'If you breach this Section, RelayManaged may seek an injunction and its actual damages. You agree this Section is reasonable in time and scope; if a court finds part of it unenforceable, the court may narrow it to the extent the law allows. Section 13 applies.',
  ] },
  { heading: '7. Confidentiality and data', paras: [
    'Everything you learn about a file, a client or a party to a file, including documents, contact and financial details and personal data, is confidential, as is non-public information about RelayManaged.',
    'Use it only to work files, keep it secure, and share it only with people who need it for the file. Do not copy, export or keep it outside the platform after a file ends, or use it to contact a party for another purpose.',
    'Tell us promptly, and within 24 hours, of any suspected unauthorised access, loss or disclosure, including a suspected phishing or wire fraud attempt. Use a unique password, no shared logins, and a device you control. These duties continue after this Agreement ends.',
  ] },
  { heading: '8. Platform', paras: [
    'RelayManaged owns the platform, its brand, templates and software. While this Agreement is in effect you have a limited, non-exclusive right to use it to work files. Do not copy or reverse engineer it, scrape it, or share your login. You keep your own tools and materials. Documents that belong to a file belong to the client or the parties to it. You may say you are a coordinator in the RelayManaged network but may not use our name or logo in marketing without permission.',
  ] },
  { heading: '9. Insurance, indemnity and liability', paras: [
    'You are not required to carry errors and omissions insurance today. You may tell us if you do and upload a certificate, including any coverage your broker provides. We may require E&O coverage of at least $1,000,000 per claim on 30 days written notice; if so, you will keep it in force and give us a current certificate.',
    'You will defend and compensate RelayManaged for losses, claims and costs that arise from your negligence, your breach of this Agreement, or your breach of your licence law.',
    'Except where the law does not allow it, our total liability to you is limited to unpaid payouts for files that have reached closing, and we are not liable for lost profits or indirect damages. The platform is provided as is; we do not promise offers, uninterrupted service, or that a file will close.',
  ] },
  { heading: '10. Conduct and removal', paras: [
    'Treat clients and parties professionally, work each file accurately, and keep the platform record current. We may pause your account, withdraw offers, or reassign a file if you miss deadlines, receive a justified complaint, or breach this Agreement. We will tell you why. If a file is reassigned, the payout goes to the coordinator who brings it to closing.',
  ] },
  { heading: '11. Ending this Agreement', paras: [
    'Either of us may end this Agreement on 14 days written notice, and we may end it immediately for a serious breach, fraud, a data incident, or the loss of your licence. When it ends you finish or hand over open files as we direct. Files that reach closing are still paid, unless you breached Section 2, 6 or 7. Sections 5 (for closed files), 6, 7, 9 and 12 continue after it ends.',
  ] },
  { heading: '12. Disputes and general terms', paras: [
    'Texas law governs this Agreement, except where the law of the state where you live or work requires otherwise. We will first try in good faith to resolve any dispute by talking, for at least 30 days after written notice. Any dispute not resolved will be decided in the state or federal courts located in Travis County, Texas, and you consent to their jurisdiction. Either of us may go to court for an injunction to protect confidential information or enforce Section 6.',
    'This Agreement is the whole agreement and replaces earlier discussions. We may change it by written notice; a change applies to new offers after 30 days and never changes the payout on a file you already accepted. You may not assign it without our consent; we may assign it to a successor to our business. Notices go by email to the address on your account. If any part is unenforceable, the rest stays in force. If you sign for a business, you confirm you can bind it, and that Sections 2, 6 and 7 bind you personally too.',
    'You agree to sign and receive this Agreement and notices electronically. Your typed name and acceptance on the platform is your signature under the federal ESIGN Act and applicable state electronic transactions law. We email you a copy.',
  ] },
  { heading: '13. State terms', paras: [
    'Some states limit how a coordinator may be paid, for example where payment depends on a transaction closing, or limit non-solicitation promises. If the law of a state changes a term of this Agreement for you or for a file, we will give you a written state addendum, and it applies to files in that state. We may decline to offer files in a state until an addendum is in place.',
    'If any part of this Agreement is not allowed where you live or work, or where a file is located, that part applies only to the extent the law permits, and the rest of the Agreement stays in force.',
  ] },
];

export interface LicenseInfo { state: string; number: string; broker: string }
export interface SignedAgreement { version: string; name: string; at: string; ip: string; license?: LicenseInfo }

export function cleanSignedName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.replace(/\s+/g, ' ').trim();
  return n.length >= 3 && n.length <= 120 && /\s/.test(n) ? n : null;
}
/** Licence state (two letters), licence number and sponsoring broker, all required: this agreement is for licensed professionals only. */
export function cleanLicense(v: unknown): LicenseInfo | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const state = typeof o.state === 'string' ? o.state.trim().toUpperCase() : '';
  const number = typeof o.number === 'string' ? o.number.replace(/\s+/g, ' ').trim() : '';
  const broker = typeof o.broker === 'string' ? o.broker.replace(/\s+/g, ' ').trim() : '';
  if (!/^[A-Z]{2}$/.test(state) || number.length < 3 || number.length > 40 || broker.length < 2 || broker.length > 120) return null;
  return { state, number, broker };
}
/** A signature counts only if it is for the current version of the text and carries licence details. */
export function isCurrentSignature(s: unknown): s is SignedAgreement {
  const x = s as SignedAgreement;
  return Boolean(s) && typeof s === 'object' && x.version === AGREEMENT_VERSION && Boolean(x.name) && Boolean(x.at) && Boolean(x.license?.number);
}
export function agreementEmailText(s: SignedAgreement): string {
  const body = SECTIONS.map((x) => `${x.heading}\n${x.paras.join('\n\n')}`).join('\n\n');
  const lic = s.license ? `\nLicence: ${s.license.state} ${s.license.number} · Sponsoring broker: ${s.license.broker}` : '';
  return `${AGREEMENT_TITLE}\nAccepted by ${s.name} on ${s.at} (version ${s.version})${lic}\n\n${body}`;
}

// The independent coordinator agreement a coordinator signs before they can receive files.
// TO SWAP IN COUNSEL'S VERSION: replace KEY_TERMS and SECTIONS below and change AGREEMENT_VERSION. Everyone who signed an older version
// is asked to sign the new one the next time they switch on "Start receiving files" or accept an offer. Nothing else needs to change.
export const AGREEMENT_VERSION = '2026-12-08-interim';
export const AGREEMENT_TITLE = 'Independent Coordinator Agreement';
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || 'RelayManaged';

export const KEY_TERMS: Array<[string, string]> = [
  ['What you do', 'Coordinate the paperwork, deadlines and communication on real estate files we offer you. You do not negotiate, advise on price or show property.'],
  ['What you are paid', 'At least $190 for every transaction that closes, and $90 for every listing that closes. Each offer shows the exact amount, and it is fixed when you accept.'],
  ['When you are paid', 'Only when a file closes, automatically, within 24 hours of confirmed closing. No partial payments, and nothing is owed on a file that cancels.'],
  ['Your status', 'You are an independent contractor. You choose your hours, can decline any offer, and handle your own taxes.'],
  ['What we ask of you', 'Keep client information confidential. For 24 months after your last file with a client we introduced you to, do not take that client\'s work outside RelayManaged. Clients you already had are not covered.'],
  ['Insurance', 'E&O insurance is not required today. We will ask if you have it, and may require it later with 30 days notice.'],
];

export interface AgreementSection { heading: string; paras: string[] }
export const SECTIONS: AgreementSection[] = [
  { heading: 'Parties', paras: [`This Agreement is between ${COMPANY} ("RelayManaged," "we") and the person or business that accepts it electronically ("Coordinator," "you"). It takes effect when you sign.`] },
  { heading: '1. Independent contractor', paras: [
    'You are an independent contractor. Nothing here makes you an employee, partner, joint venturer or agent of RelayManaged.',
    'You decide when, where and how you work, within the deadlines of each file. You provide your own equipment and software other than the RelayManaged platform. You may decline any offer and may work for others, including other coordination companies, subject to Section 5.',
    'You are responsible for your own taxes, business licences and insurance. We report payments to you as the law requires, and you give us the tax information we ask for. We provide no benefits.',
  ] },
  { heading: '2. Services and limits', paras: [
    'You provide administrative coordination for files you accept: tracking deadlines, collecting and organising documents, communicating status, updating checklists and keeping the platform record accurate.',
    'You will not negotiate terms or price, advise a party on legal, tax or financial matters, give an opinion on value, show property, or do anything else that requires a real estate licence in the state where the property is located. You are responsible for knowing those limits.',
    'If you hold a real estate licence, you confirm you have any approval your sponsoring broker requires for this work, and you will give us a copy on request.',
    'You will not hold, receive or direct money belonging to a party to a file, and you will never change wiring instructions. Report any request to do so to us at once.',
  ] },
  { heading: '3. Offers', paras: [
    'We offer files by state and deal type through the platform and by email. An offer stays open for 24 hours; after that it may go to another coordinator.',
    'When you accept an offer, you agree to work that file through to closing or until we or the client end it, and the payout on the offer is fixed for that file. We do not promise any number of offers.',
    'Follow the service standards: accept or decline within 24 hours; introduce yourself to the client and confirm key dates within 1 business day of accepting; update the checklist and answer messages within 1 business day; flag any deadline at risk at least 2 days ahead; keep documents and messages in the platform; confirm closing promptly; keep your availability and monthly capacity up to date.',
  ] },
  { heading: '4. Payment', paras: [
    'We pay you the payout stated on each offer you accept. It is never less than $190 for a transaction that closes, and is the stated listing payout (currently $90) for a listing that closes. It can be higher.',
    'Payment is earned only on closing. There are no partial, milestone or hourly payments. A file closes when you confirm the closing on the platform and the client confirms it; if the client does not respond, it is treated as closed 5 business days after you confirm.',
    'We release the payout automatically through our payment provider within 24 hours of closing. You must keep a payment account connected and verified to receive it, and we may hold a payout until you do.',
    'If a file is cancelled, expires or is terminated before closing, no payout is owed. If a file is disputed, or a client raises a concern about your work, we may hold the payout until it is resolved in good faith. If we pay you in error, you return the overpayment and we may deduct it from later payouts.',
    'We may change the $190 transaction minimum and the $90 listing payout for new offers on 30 days written notice. A change never applies to a file you have already accepted.',
  ] },
  { heading: '5. Introduced clients (24 months)', paras: [
    'RelayManaged finds and pays to bring clients to the platform. For 24 months after the last file you worked for a client you first worked with through the platform, you will not provide coordination services to that client outside the platform in a way that avoids the fees clients pay RelayManaged.',
    'This does not cover clients you worked with before you signed, a client who contacts you with no introduction through the platform, or work on a file that was not offered through the platform and that you are not diverting from it. You may always work for other companies and clients, and for yourself, outside this Section.',
    'If you breach this Section, RelayManaged may seek an injunction and its actual damages. You agree this Section is reasonable in time and scope; if a court finds part of it unenforceable, the court may narrow it to the extent the law allows.',
  ] },
  { heading: '6. Confidentiality and data', paras: [
    'Everything you learn about a file, a client or a party to a file, including documents, contact and financial details and personal data, is confidential, as is non-public information about RelayManaged.',
    'Use it only to work files, keep it secure, and share it only with people who need it for the file. Do not copy, export or keep it outside the platform after a file ends, or use it to contact a party for another purpose.',
    'Tell us promptly, and within 24 hours, of any suspected unauthorised access, loss or disclosure, including a suspected phishing or wire fraud attempt. Use a unique password, no shared logins, and a device you control. These duties continue after this Agreement ends.',
  ] },
  { heading: '7. Platform', paras: [
    'RelayManaged owns the platform, its brand, templates and software. While this Agreement is in effect you have a limited, non-exclusive right to use it to work files. Do not copy or reverse engineer it, scrape it, or share your login. You keep your own tools and materials. Documents that belong to a file belong to the client or the parties to it. You may say you are a coordinator in the RelayManaged network but may not use our name or logo in marketing without permission.',
  ] },
  { heading: '8. Insurance, indemnity and liability', paras: [
    'You are not required to carry errors and omissions insurance today. You may tell us if you do and upload a certificate. We may require E&O coverage of at least $1,000,000 per claim on 30 days written notice; if so, you will keep it in force and give us a current certificate.',
    'You will defend and compensate RelayManaged for losses, claims and costs that arise from your negligence, your breach of this Agreement, or your performing activity that requires a licence you do not hold.',
    'Except where the law does not allow it, our total liability to you is limited to unpaid payouts for files that have reached closing, and we are not liable for lost profits or indirect damages. The platform is provided as is; we do not promise offers, uninterrupted service, or that a file will close.',
  ] },
  { heading: '9. Conduct and removal', paras: [
    'Treat clients and parties professionally, work each file accurately, and keep the platform record current. We may pause your account, withdraw offers, or reassign a file if you miss deadlines, receive a justified complaint, or breach this Agreement. We will tell you why. If a file is reassigned, the payout goes to the coordinator who brings it to closing.',
  ] },
  { heading: '10. Ending this Agreement', paras: [
    'Either of us may end this Agreement on 14 days written notice, and we may end it immediately for a serious breach, fraud or a data incident. When it ends you finish or hand over open files as we direct. Files that reach closing are still paid, unless you breached Section 5 or 6. Sections 4 (for closed files), 5, 6, 8 and 11 continue after it ends.',
  ] },
  { heading: '11. Disputes and general terms', paras: [
    'Texas law governs this Agreement. We will first try in good faith to resolve any dispute by talking, for at least 30 days after written notice. Any dispute not resolved will be decided in the state or federal courts located in Travis County, Texas, and you consent to their jurisdiction. Either of us may go to court for an injunction to protect confidential information or enforce Section 5.',
    'This Agreement is the whole agreement and replaces earlier discussions. We may change it by written notice; a change applies to new offers after 30 days and never changes the payout on a file you already accepted. You may not assign it without our consent; we may assign it to a successor to our business. Notices go by email to the address on your account. If any part is unenforceable, the rest stays in force. If you sign for a business, you confirm you can bind it, and that Sections 5 and 6 bind you personally too.',
    'You agree to sign and receive this Agreement and notices electronically. Your typed name and acceptance on the platform is your signature under the federal ESIGN Act and the Texas Uniform Electronic Transactions Act. We email you a copy.',
  ] },
];

export interface SignedAgreement { version: string; name: string; at: string; ip: string }

export function cleanSignedName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.replace(/\s+/g, ' ').trim();
  return n.length >= 3 && n.length <= 120 && /\s/.test(n) ? n : null;
}
/** A signature counts only if it is for the current version of the text. */
export function isCurrentSignature(s: unknown): s is SignedAgreement {
  return Boolean(s) && typeof s === 'object' && (s as SignedAgreement).version === AGREEMENT_VERSION && Boolean((s as SignedAgreement).name) && Boolean((s as SignedAgreement).at);
}
export function agreementEmailText(s: SignedAgreement): string {
  const body = SECTIONS.map((x) => `${x.heading}\n${x.paras.join('\n\n')}`).join('\n\n');
  return `${AGREEMENT_TITLE}\nAccepted by ${s.name} on ${s.at} (version ${s.version})\n\n${body}`;
}

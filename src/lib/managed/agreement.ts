// The independent coordinator agreement (draft v5): administrative coordination only. A real estate licence is not required; licence status is disclosed.
// TO SWAP IN COUNSEL'S VERSION: replace KEY_TERMS and SECTIONS below and change AGREEMENT_VERSION. Everyone who signed an older version
// is asked to sign the new one the next time they switch on "Start receiving files" or accept an offer. Nothing else needs to change.
export const AGREEMENT_VERSION = '2026-12-10-admin-v5';
export const AGREEMENT_TITLE = 'Independent Coordinator Agreement';
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || 'RelayManaged';

export const KEY_TERMS: Array<[string, string]> = [
  ['Who this is for', 'Independent administrative transaction coordinators. A real estate licence is not required. You tell us whether you hold one.'],
  ['What you do', 'Administrative coordination of the real estate files we offer you: documents, deadlines, checklists and communication. You do not negotiate, advise, show property or do anything that requires a real estate licence.'],
  ['What you are paid', 'A fixed fee per file: at least $190 for a transaction file and $90 for a listing file. Each offer shows the exact amount, and it is fixed when you accept. It is never a percentage of any commission.'],
  ['When you are paid', 'When you complete the agreed administrative work on the file: you mark it Clear to Close and the agent or brokerage confirms. Paid automatically in the next biweekly payout run, so every file completed in the two weeks before a payout day is paid on it. Not dependent on the transaction closing. Where your state requires it, we pay your sponsoring broker instead.'],
  ['Your licence (if any)', 'Tell us if you hold a licence, with the state, number and sponsoring brokerage, and tell us within 2 business days if it changes. Your licence is not used for this work. Where your state requires it, your sponsoring broker must approve this work in writing.'],
  ['Your status', 'You are an independent contractor. You choose your hours, can decline any offer, and handle your own taxes.'],
  ['What we ask of you', 'Keep client information confidential. For 24 months after your last file with a client we introduced you to, do not take that client\'s work outside RelayManaged. Clients you already had are not covered. State law may limit this.'],
  ['Insurance', 'E&O insurance is not required today. We will ask if you have it, and may require it later with 30 days notice.'],
];

export interface AgreementSection { heading: string; paras: string[] }
export const SECTIONS: AgreementSection[] = [
  { heading: 'Parties', paras: [`This Agreement is between ${COMPANY} (“RelayManaged,” “we”) and the individual or business that accepts it electronically (“Coordinator,” “you”). It takes effect when you sign.`] },
  { heading: '1. Independent contractor', paras: [
    "You are an independent contractor. Nothing here makes you an employee, partner, joint venturer or agent of RelayManaged.",
    "You decide when, where and how you work, within the deadlines of each file. You provide your own equipment and software other than the RelayManaged platform. You may decline any offer and may work for others, including other coordination companies, subject to Section 6.",
    "You are responsible for your own taxes, business licences and insurance. We report payments to you as the law requires, and you give us the tax information we ask for. We provide no benefits.",
  ] },
  { heading: '2. Eligibility and licence disclosure', paras: [
    "2.1 A real estate licence is not required to be a Coordinator. You confirm you are at least 18, may lawfully work in the United States, and will give us accurate identity and contact information. We may verify it.",
    "2.2 When you sign you tell us whether you hold a real estate licence of any kind. If you do, you give us the state, licence number and the name of your sponsoring or employing brokerage. Tell us within 2 business days if that information changes, including if your licence expires, lapses, is suspended, revoked or restricted, or if you are disciplined. We may verify it with the licensing authority and may pause your account while we look into it.",
    "2.3 If you hold a licence, it is not being used for work under this Agreement. Holding a licence does not authorise you to perform brokerage activity for RelayManaged or for any brokerage other than the one with which you are properly affiliated, except where the law expressly allows it.",
    "2.4 If the law of your state or your sponsoring broker’s policies require your broker to approve this work or to receive payment for it, you will obtain that approval in writing before accepting files, give us a copy on request, and tell us so that we pay as the law requires. You are responsible for following your own licence law, including any rules on who may pay you.",
    "2.5 You will not take a file where doing so would breach your licence or the law of the state where the property is located.",
  ] },
  { heading: '3. Services and limits', paras: [
    "3.1 You provide administrative transaction coordination for files you accept. Permitted work includes: opening transaction files; organising contracts and documents; entering dates and deadlines from executed contracts; tracking contingency deadlines; coordinating inspection scheduling; requesting missing documents; sending administrative reminders; coordinating with title and escrow companies, lenders and agents for administrative purposes; maintaining transaction checklists; and preparing closing packages.",
    "3.2 You will not perform any activity that requires a real estate licence, including: negotiating offers, price or terms; explaining contract terms or advising anyone on their contractual obligations; recommending changes to a contract; showing property; soliciting listings; representing a buyer or seller; negotiating commission splits; or giving real estate, legal, tax or financial advice. You will not give an opinion on value.",
    "3.3 You may communicate with clients, agents, lenders and title companies for administrative purposes. What matters is what you communicate. Refer any question that calls for professional judgment to the licensed agent or the client’s attorney.",
    "3.4 You are responsible for knowing the rules of the state where the property is located, including where attorneys handle contracts or closings.",
    "3.5 You will not hold, receive or direct money belonging to a party to a file, and you will never change wiring instructions. Report any request to do so to us at once.",
  ] },
  { heading: '4. Offers', paras: [
    "We offer files by state and deal type through the platform and by email. An offer stays open for 24 hours; after that it may go to another coordinator.",
    "When you accept an offer, you agree to carry out the assigned administrative work on that file until it is complete or until we or the client end it. The fixed fee on the offer applies to that file. We do not promise any number of offers.",
    "Follow the service standards: accept or decline within 24 hours; introduce yourself to the client and confirm key dates within 1 business day of accepting; update the checklist and answer messages within 1 business day; flag any deadline at risk at least 2 days ahead; keep documents and messages in the platform; keep your availability and monthly capacity up to date.",
  ] },
  { heading: '5. Fixed fee and payment', paras: [
    "5.1 Fixed fee. For each file you accept you receive the fixed fee stated on the offer. It is never less than $190 for a transaction file or $90 for a listing file, and it can be higher. It is a predetermined fee for administrative services. It is not a commission, is not a percentage of any commission or price, and is not payment for negotiating, procuring or facilitating a sale.",
    "5.2 When the fee is earned. The fee is earned when you complete the agreed administrative deliverables for the file: document organisation, deadline tracking, administrative follow-up, platform checklist updates and a final file review. Completion is documented on the platform: you mark the file Clear to Close and the agent or brokerage confirms it. Those two confirmations are evidence that the administrative work is complete. They are not themselves the event that creates your right to the fee, which is earned by completing the work.",
    "5.3 Not dependent on closing. Your right to the fee does not depend on the sale or purchase closing, funding or disbursing. If the transaction ends or does not close after the administrative deliverables are complete, you keep the fixed fee you earned.",
    "5.4 Files that end early or are incomplete. If a file ends before the administrative deliverables are complete, no fee is owed for that file unless we agree otherwise in writing. If you have not completed the deliverables you are not owed the full fee until you do.",
    "5.5 Delayed confirmation. You mark the file Clear to Close on the platform. If the agent or brokerage does not respond within 5 business days, the file is treated as complete unless they opened a dispute or we paused it. Completion is then decided on the objective deliverables on the platform.",
    "5.6 How and when we pay. We release fees through our payment provider in a payout run every other week. Every file confirmed complete on or before a payout day is paid on that day. A file confirmed after a payout day is paid on the next one. You must keep a payment account connected and verified, and we may hold a payout until you do. Section 2.4 and Section 13 may change who is paid.",
    "5.7 Disputes and errors. If a file is disputed, or a client raises a concern about your work, we may hold the payout until it is resolved in good faith. If we pay you in error, you return the overpayment and we may deduct it from later payouts.",
    "5.8 Changes. We may change the $190 and $90 minimums for new offers on 30 days written notice. A change never applies to a file you have already accepted.",
  ] },
  { heading: '6. Introduced clients (24 months)', paras: [
    "RelayManaged finds and pays to bring clients to the platform. For 24 months after the last file you worked for a client you first worked with through the platform, you will not provide coordination services to that client outside the platform in a way that avoids the fees clients pay RelayManaged.",
    "This does not cover clients you worked with before you signed, a client who contacts you with no introduction through the platform, or work on a file that was not offered through the platform and that you are not diverting from it. You may always work for other companies and clients, and for yourself, outside this Section.",
    "If you breach this Section, RelayManaged may seek an injunction and its actual damages. You agree this Section is reasonable in time and scope; if a court finds part of it unenforceable, the court may narrow it to the extent the law allows. Section 13 applies.",
  ] },
  { heading: '7. Confidentiality and data', paras: [
    "Everything you learn about a file, a client or a party to a file, including documents, contact and financial details and personal data, is confidential, as is non-public information about RelayManaged.",
    "Use it only to work files, keep it secure, and share it only with people who need it for the file. Do not copy, export or keep it outside the platform after a file ends, or use it to contact a party for another purpose.",
    "Tell us promptly, and within 24 hours, of any suspected unauthorised access, loss or disclosure, including a suspected phishing or wire fraud attempt. Use a unique password, no shared logins, and a device you control. These duties continue after this Agreement ends.",
  ] },
  { heading: '8. Platform', paras: [
    "RelayManaged owns the platform, its brand, templates and software. While this Agreement is in effect you have a limited, non-exclusive right to use it to work files. Do not copy or reverse engineer it, scrape it, or share your login. You keep your own tools and materials. Documents that belong to a file belong to the client or the parties to it. You may say you are a coordinator in the RelayManaged network but may not use our name or logo in marketing without permission.",
  ] },
  { heading: '9. Insurance, indemnity and liability', paras: [
    "You are not required to carry errors and omissions insurance today. You may tell us if you do and upload a certificate, including any coverage your broker provides. We may require E&O coverage of at least $1,000,000 per claim on 30 days written notice; if so, you will keep it in force and give us a current certificate.",
    "You will defend and compensate RelayManaged for losses, claims and costs that arise from your negligence, your breach of this Agreement, or your performing activity that requires a licence you do not hold or are not authorised to use.",
    "Except where the law does not allow it, our total liability to you is limited to unpaid fees for work you have completed, and we are not liable for lost profits or indirect damages. The platform is provided as is; we do not promise offers, uninterrupted service, or that a file will close.",
  ] },
  { heading: '10. Conduct and removal', paras: [
    "Treat clients and parties professionally, work each file accurately, and keep the platform record current. We may pause your account, withdraw offers, or reassign a file if you miss deadlines, receive a justified complaint, or breach this Agreement. We will tell you why. If a file is reassigned, the fee for the remaining work goes to the coordinator who completes it.",
  ] },
  { heading: '11. Ending this Agreement', paras: [
    "Either of us may end this Agreement on 14 days written notice, and we may end it immediately for a serious breach, fraud, a data incident, or the loss of a licence you rely on. When it ends you finish or hand over open files as we direct. Fees you have earned are still paid, unless you breached Section 3, 6 or 7. Sections 5 (for earned fees), 6, 7, 9 and 12 continue after it ends.",
  ] },
  { heading: '12. Disputes and general terms', paras: [
    "Texas law governs this Agreement, except where the law of the state where you live or work requires otherwise. We will first try in good faith to resolve any dispute by talking, for at least 30 days after written notice. Any dispute not resolved will be decided in the state or federal courts located in Travis County, Texas, and you consent to their jurisdiction. Either of us may go to court for an injunction to protect confidential information or enforce Section 6.",
    "This Agreement is the whole agreement and replaces earlier discussions. We may change it by written notice; a change applies to new offers after 30 days and never changes the fee on a file you already accepted. You may not assign it without our consent; we may assign it to a successor to our business. Notices go by email to the address on your account. If any part is unenforceable, the rest stays in force. If you sign for a business, you confirm you can bind it, and that Sections 3, 6 and 7 bind you personally too.",
    "You agree to sign and receive this Agreement and notices electronically. Your typed name and acceptance on the platform is your signature under the federal ESIGN Act and applicable state electronic transactions law. We email you a copy.",
  ] },
  { heading: '13. State-specific licensing and compensation requirements', paras: [
    "13.1 Administrative services. Coordinator is engaged solely to perform administrative transaction coordination services as described in this Agreement. Coordinator is not authorised to perform activities requiring a real estate licence unless separately authorised and legally permitted under applicable state law.",
    "13.2 Compensation restrictions. Notwithstanding any other compensation provision in this Agreement, compensation shall be structured in accordance with applicable state licensing laws and regulations. Where required, Coordinator shall receive predetermined compensation for administrative services performed, independent of whether a real estate transaction closes.",
    "13.3 Licensed coordinators. Possession of an active real estate licence does not independently authorise Coordinator to perform brokerage activities for RelayManaged or any brokerage other than the brokerage with which Coordinator is properly affiliated, except where expressly permitted by applicable law.",
    "13.4 State-specific requirements. Coordinator shall comply with any state addendum we give you for the state where the property and transaction are located. Where state law imposes additional restrictions, those requirements control over any inconsistent provision of this Agreement. We may decline to offer files in a state until its addendum is in place.",
    "13.5 No brokerage authority. Nothing in this Agreement establishes RelayManaged as a real estate brokerage, authorises Coordinator to represent a buyer or seller, or permits Coordinator to negotiate or otherwise perform licensed real estate activities.",
    "13.6 Severability by state. If any part of this Agreement is not allowed where you live or work, or where a file is located, that part applies only to the extent the law permits, and the rest stays in force.",
  ] },
];

export interface LicenseInfo { state: string; number: string; broker: string }
export interface SignedAgreement { version: string; name: string; at: string; ip: string; licensed?: boolean; license?: LicenseInfo }

export function cleanSignedName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.replace(/\s+/g, ' ').trim();
  return n.length >= 3 && n.length <= 120 && /\s/.test(n) ? n : null;
}
/** Licence details are optional now. Someone who says they hold a licence must give the state, number and sponsoring brokerage ("independent" is fine for a broker with no sponsor). */
export function cleanLicense(v: unknown): LicenseInfo | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const state = typeof o.state === 'string' ? o.state.trim().toUpperCase() : '';
  const number = typeof o.number === 'string' ? o.number.replace(/\s+/g, ' ').trim() : '';
  const broker = typeof o.broker === 'string' ? o.broker.replace(/\s+/g, ' ').trim() : '';
  if (!/^[A-Z]{2}$/.test(state) || number.length < 3 || number.length > 40 || broker.length < 2 || broker.length > 120) return null;
  return { state, number, broker };
}
/** A signature counts only if it is for the current version of the text. Licence details are required only when the signer said they hold a licence. */
export function isCurrentSignature(s: unknown): s is SignedAgreement {
  const x = s as SignedAgreement;
  return Boolean(s) && typeof s === 'object' && x.version === AGREEMENT_VERSION && Boolean(x.name) && Boolean(x.at) && (x.licensed !== true || Boolean(x.license?.number));
}
export function agreementEmailText(s: SignedAgreement): string {
  const body = SECTIONS.map((x) => `${x.heading}\n${x.paras.join('\n\n')}`).join('\n\n');
  const lic = s.licensed === false ? '\nLicence: none held' : s.license ? `\nLicence: ${s.license.state} ${s.license.number} · Sponsoring broker: ${s.license.broker}` : '';
  return `${AGREEMENT_TITLE}\nAccepted by ${s.name} on ${s.at} (version ${s.version})${lic}\n\n${body}`;
}

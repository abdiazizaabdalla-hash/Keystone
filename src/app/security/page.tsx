import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';
import { SUPPORT_EMAIL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Security and trust | Relay TC',
  description: 'How Relay TC protects transaction files: encryption, access, e-signature records, AI contract reading, data export and deletion, and what we do not have yet.',
};

export default function SecurityPage() {
  return (
    <LegalPage title="Security and trust" updated="November 26, 2026">
      <section>
        <p>
          Relay holds contracts, contact details and payment information for real estate deals, so brokers and agents are right to ask
          how it is protected. This page states what is in place today and, just as plainly, what is not. Where something is not here yet,
          we say so rather than imply it.
        </p>
      </section>

      <section>
        <h2>Where your data lives</h2>
        <ul>
          <li>The database, sign-in and document storage run on Supabase, and the app runs on Vercel. Payments run on Stripe and email on Resend.</li>
          <li>Data is encrypted in transit (HTTPS) and at rest by those providers.</li>
          <li>Uploaded documents are kept in private storage. They are opened through signed, expiring links and access checks, never public addresses.</li>
          <li>Connection tokens for Google Calendar, QuickBooks and Slack are encrypted again by Relay before they are saved.</li>
        </ul>
      </section>

      <section>
        <h2>Who can see a file</h2>
        <ul>
          <li>Every request is checked against your role. An agent sees the deals they are on, a team member sees their own deals, and a person invited to sign sees only the document sent to them.</li>
          <li>A brokerage&rsquo;s compliance desk is status-only by default. It shows open files and late steps, not prices, client names, documents or messages.</li>
          <li>An agent&rsquo;s private contacts and private messages are not shown to the brokerage.</li>
          <li>Access to production systems is limited to the people who run Relay.</li>
        </ul>
      </section>

      <section>
        <h2>Signing in</h2>
        <ul>
          <li>Passwords are stored only as one-way hashes by our authentication provider.</li>
          <li>Two-step sign-in with an authenticator app is available to every account in Account settings. It is optional today. We do not yet require it for owners or administrators.</li>
          <li>Single sign-on (SSO) is not available.</li>
        </ul>
      </section>

      <section>
        <h2>E-signatures</h2>
        <ul>
          <li>Signers are told they are signing electronically, in line with the U.S. ESIGN Act and UETA.</li>
          <li>Each signed document gets a final certificate page with the signer&rsquo;s name, the time of signing, their IP address and a SHA-256 fingerprint of the original document, so later changes can be detected.</li>
          <li>Whether an e-signature is accepted for a particular form is decided by the parties and by state rules. Relay is not a law firm and does not give legal advice.</li>
        </ul>
      </section>

      <section>
        <h2>AI contract reading</h2>
        <ul>
          <li>The AI reads a contract only when a user uploads it and asks Relay to read it. Nothing is read in the background.</li>
          <li>The document is sent to Anthropic to extract the details and the result comes back to the user. Relay does not use your documents to train models. Anthropic&rsquo;s commercial API terms also do not allow training on API inputs by default.</li>
          <li>Each read is logged so we can troubleshoot it. Results are saved with the transaction, and the AI does not move money or send anything on its own.</li>
          <li>We do not currently operate a zero-data-retention arrangement with Anthropic, and we do not claim one.</li>
        </ul>
      </section>

      <section>
        <h2>Records, export and deletion</h2>
        <ul>
          <li>Files stay in your account while it is active, including closed deals in the archive. State retention rules differ, and meeting them is the broker&rsquo;s responsibility. Keep your own copy of anything you are required to retain.</li>
          <li>You can download a copy of your data from your Account page, and you can ask for your account and data to be deleted. On closing an account we delete or anonymize content within about 30 days, except records we must keep and backups that expire on their normal cycle.</li>
          <li>Bulk export of every file for a whole brokerage is something we help with directly on request. A self-serve button for it does not exist yet.</li>
        </ul>
      </section>

      <section>
        <h2>What we do not have yet</h2>
        <ul>
          <li>No SOC 2 or ISO 27001 report. Relay is a young company and has not been audited. If your brokerage requires one, we are not the right fit today.</li>
          <li>No SSO and no required two-step sign-in.</li>
          <li>No independent penetration test report to share.</li>
          <li>Files are not automatically locked after closing.</li>
        </ul>
        <p>These are on our list. We will update this page when any of them changes, and the date above will change with it.</p>
      </section>

      <section>
        <h2>Reporting a problem</h2>
        <p>
          If you find a security issue, or need our answers for a vendor review, write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          We will reply directly. See also our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Service</a>.
        </p>
      </section>
    </LegalPage>
  );
}

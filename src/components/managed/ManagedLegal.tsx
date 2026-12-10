import LegalPage from '@/components/LegalPage';
import { SUPPORT_EMAIL } from '@/lib/site';

// RelayManaged Terms and Privacy Policy. Plain-language drafts: have a Texas lawyer review before real customers sign up.

export function ManagedTerms() {
  return (
    <LegalPage title="Terms of Service" updated="December 8, 2026">
      <section>
        <p>
          These terms govern your use of RelayManaged (&ldquo;RelayManaged,&rdquo; &ldquo;we,&rdquo; &ldquo;us&rdquo;), a service that connects
          real estate agents and brokerages with vetted, independent transaction coordinators who manage the work between an
          accepted contract and closing. By signing in or using RelayManaged you agree to these terms. If you use it for a
          brokerage or other organization, you confirm you may accept these terms for it.
        </p>
      </section>

      <section>
        <h2>1. Accounts</h2>
        <p>
          Accounts are created by invitation. Give accurate information, keep your password confidential, and tell us promptly
          if you think your account has been used without your permission. You are responsible for activity under your account.
        </p>
      </section>

      <section>
        <h2>2. What RelayManaged is, and what it is not</h2>
        <p>
          RelayManaged is a coordination service. It is not a brokerage, escrow or title company, law firm, or financial
          institution, and nothing here is legal, tax, or financial advice. Coordinators do administrative and organizational
          work on a file. They do not negotiate, give advice about price or terms, or act as a licensed agent for anyone.
          The agent and brokerage remain responsible for their transactions, deadlines, and compliance with state and
          brokerage requirements.
        </p>
      </section>

      <section>
        <h2>3. For agents and brokerages</h2>
        <ul>
          <li>When you hand off a file, you see the fee for it before you confirm. The fee for a file is fixed when you request it.</li>
          <li>Fees are billed once the coordinator’s administrative work on the file is confirmed complete. The fee does not depend on the sale closing, unless your agreement with us says otherwise.</li>
          <li>You agree to give the coordinator accurate information and the documents they need, and to respond to their questions in good time.</li>
          <li>Coordinators are independent contractors matched by RelayManaged. We may reassign a file to another coordinator if needed and will tell you when we do.</li>
        </ul>
      </section>

      <section>
        <h2>4. For coordinators</h2>
        <ul>
          <li>You work as an independent contractor, not as an employee of RelayManaged or of the agent or brokerage. You are responsible for your own taxes, insurance, and equipment.</li>
          <li>Pay for each file is shown on the offer and is locked when you accept it. It is a fixed fee, paid through Stripe in the biweekly payout run after Clear to Close is confirmed by both sides. It does not depend on the sale closing.</li>
          <li>Your coordinator agreement, which you accept before receiving files, adds terms on confidentiality, conduct, and working with the people we introduce you to. If it conflicts with these terms, the coordinator agreement controls for coordinator work.</li>
          <li>Keep every file&rsquo;s information confidential. Use it only to do the work on that file.</li>
        </ul>
      </section>

      <section>
        <h2>5. Your content and data</h2>
        <p>
          You own the content you put into RelayManaged, including transactions, documents, messages, and contact details
          (&ldquo;Your Content&rdquo;). You give us permission to store, process, and display it only as needed to run the service and to
          share it with the people involved in your file. You are responsible for having the right to upload what you upload
          and for any consent needed from the people whose information you enter. How we handle personal information is
          described in our <a href="/privacy">Privacy Policy</a>.
        </p>
      </section>

      <section>
        <h2>6. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>break the law or use the service to defraud, harass, or deceive anyone;</li>
          <li>upload malware, or try to reach data that is not yours, probe or disrupt the service, or bypass its limits or security;</li>
          <li>copy or scrape the service at scale, or resell it as a competing service;</li>
          <li>share your login with anyone else.</li>
        </ul>
        <p>We may suspend or limit an account that breaks these rules or puts the service or other users at risk.</p>
      </section>

      <section>
        <h2>7. Payments</h2>
        <p>
          Payments are processed by Stripe. We do not store full card or bank numbers. Fees already paid are not refunded
          except where required by law or agreed with you in writing. We may change our default prices with notice; a change
          does not affect files already requested.
        </p>
      </section>

      <section>
        <h2>8. Availability and changes</h2>
        <p>
          We work to keep the service available and your data safe, but we provide it &ldquo;as is&rdquo; and do not promise it will be
          uninterrupted or error-free. Automated features, such as due-date calculations, can make mistakes; always review them.
          We may change or retire features, and will give notice of changes that significantly affect you.
        </p>
      </section>

      <section>
        <h2>9. Ending your account</h2>
        <p>
          You can stop using RelayManaged at any time and ask us to delete your account and data (see the Privacy Policy).
          We may close accounts that break these terms, with notice where reasonable. Open files must be handed over or
          completed first. After closure we delete or anonymize your content within a reasonable period, except records we
          must keep by law or for legitimate business reasons such as payment records.
        </p>
      </section>

      <section>
        <h2>10. Liability</h2>
        <p>
          To the fullest extent the law allows, RelayManaged is not liable for indirect, incidental, special, or
          consequential losses, lost commissions, or missed deadlines arising from your use of the service, and our total
          liability for any claim is limited to the fees you paid us for the file the claim relates to. Nothing here limits
          liability that cannot legally be limited.
        </p>
      </section>

      <section>
        <h2>11. General</h2>
        <p>
          These terms, with any written agreement we sign with you, are the whole agreement about RelayManaged. If part of
          them is found unenforceable, the rest stays in effect. We may update these terms; if a change is significant we will
          tell you in the app or by email, and continued use after the change means you accept it. These terms are governed by
          the laws of the State of Texas.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Questions about these terms: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </p>
      </section>
    </LegalPage>
  );
}

export function ManagedPrivacy() {
  return (
    <LegalPage title="Privacy Policy" updated="December 8, 2026">
      <section>
        <p>
          This policy explains what information RelayManaged (&ldquo;we&rdquo;) collects, how we use it, who we share it with, and the
          choices you have. You will put other people&rsquo;s information into RelayManaged (buyers, sellers, agents, lenders), so we
          keep the explanation specific.
        </p>
      </section>

      <section>
        <h2>Information we collect</h2>
        <ul>
          <li><strong>Account details:</strong> your name, email address, password (stored as a one-way hash by our sign-in provider), and your role.</li>
          <li><strong>Coordinator application details:</strong> name, contact details, states you work in, experience, and capacity, from the Careers form and your profile. If you choose to upload proof of insurance, we store it.</li>
          <li><strong>Contact requests:</strong> what you send through the Contact and Careers forms.</li>
          <li><strong>File content you enter or upload:</strong> property addresses, dates, checklists, contact details for parties to a deal, uploaded contracts and other documents, and messages between you and your coordinator or agent.</li>
          <li><strong>Payment details:</strong> handled by Stripe. We keep customer and payout account IDs and payment status, not full card or bank numbers.</li>
          <li><strong>Usage and device data:</strong> basic logs such as IP address, browser type, and actions taken (for example sign-ins and downloads), used for security and troubleshooting.</li>
        </ul>
      </section>

      <section>
        <h2>How we use it</h2>
        <ul>
          <li>to run the service: match files with coordinators, show each person the files they are on, send reminders and notices, and keep a record of what happened;</li>
          <li>to review coordinator applications and contact you about them;</li>
          <li>to bill agents and brokerages and to pay coordinators;</li>
          <li>to keep the service secure, prevent abuse, and investigate problems;</li>
          <li>to contact you about your account, security, and changes to the service.</li>
        </ul>
        <p>We do not sell personal information and we do not use your file content to advertise to you or anyone else.</p>
      </section>

      <section>
        <h2>Who we share it with</h2>
        <p>We use a small number of service providers. They process data only for us:</p>
        <ul>
          <li><strong>Supabase</strong> &mdash; database, sign-in, and file storage;</li>
          <li><strong>Vercel</strong> &mdash; hosting and privacy-friendly page-view statistics for our public pages (no cookies, and no information about your files);</li>
          <li><strong>Stripe</strong> &mdash; payments and coordinator payouts;</li>
          <li><strong>Resend</strong> &mdash; sending email;</li>
          <li><strong>Sentry</strong> &mdash; error monitoring.</li>
        </ul>
        <p>
          Within RelayManaged, what others can see follows the file: the agent or brokerage who handed it off, the coordinator
          working it, and our operations team can see it. A coordinator sees only the files they have been offered or have
          accepted. We may also disclose information when the law requires it or to protect people&rsquo;s safety and our rights,
          or as part of a merger or sale of the business (with notice to you).
        </p>
      </section>

      <section>
        <h2>How we protect it</h2>
        <p>
          Data is encrypted in transit and at rest by our providers. Documents are kept in private storage and opened only
          through short-lived signed links. Access is checked on the server for every request, and we limit who at
          RelayManaged can reach production systems. No system is perfectly secure; if we learn of a breach affecting your
          information we will notify you as the law requires.
        </p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <p>
          We keep your content while your account is active. When you close your account we delete or anonymize your content
          within a reasonable period (typically within 30 days), except records we must keep for tax, accounting, or legal
          reasons and backups that expire on their normal cycle.
        </p>
      </section>

      <section>
        <h2>Your choices and rights</h2>
        <ul>
          <li><strong>Access and correction:</strong> you can see and edit your information in the app, or ask us to.</li>
          <li><strong>Deletion:</strong> you can ask us to delete your account and data by emailing us.</li>
          <li>Depending on where you live, you may have additional rights (for example under Texas or California law) to know what we hold, correct it, delete it, or object to certain uses. Contact us and we will respond within the time the law requires.</li>
        </ul>
        <p>
          If you are the buyer, seller, or other party on someone else&rsquo;s transaction and want your information corrected or
          removed, contact the agent or coordinator who entered it, or email us and we will help.
        </p>
      </section>

      <section>
        <h2>Cookies and local storage</h2>
        <p>
          RelayManaged uses your browser&rsquo;s local storage to keep you signed in and to remember interface settings, such as
          whether you have seen the guided tour. We do not use advertising cookies or third-party ad trackers. On our public
          pages we count visits with cookie-free analytics (page, referring site, country, device type); it is not used inside
          your signed-in workspace.
        </p>
      </section>

      <section>
        <h2>Children</h2>
        <p>RelayManaged is for business use by adults and is not directed to children under 16.</p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>We will post updates here and, for meaningful changes, tell you in the app or by email before they take effect.</p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Privacy questions and requests: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </p>
      </section>
    </LegalPage>
  );
}

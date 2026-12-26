import { ProsePage } from "@/components/marketing/prose-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/privacy");

export default function PrivacyPage() {
  return (
    <ProsePage title="Privacy Policy" path="/privacy">
      <p>This policy explains what data CrawlSite.si collects, why, and the choices you have.</p>
      <h2>Data we collect</h2>
      <ul>
        <li>
          <strong>Account data:</strong> your name, email address and a securely hashed password (we never store
          passwords in plain text).
        </li>
        <li>
          <strong>Website data:</strong> the URLs you add and the publicly available content of those websites, which
          our crawler reads to produce your reports.
        </li>
        <li>
          <strong>Billing data:</strong> subscription status and identifiers from Dodo Payments. Card details are
          handled entirely by Dodo Payments and never reach our servers.
        </li>
        <li>
          <strong>Technical data:</strong> IP address and browser user agent for sign-in sessions and abuse prevention.
        </li>
        <li>
          <strong>Google user data:</strong> if you choose to sign in with Google or connect Google Search Console. See
          below.
        </li>
      </ul>
      <h2>Google user data</h2>
      <p>
        <strong>Sign in with Google.</strong> We receive your Google account&apos;s name, email address and account ID, and use them
        only to create and sign in to your CrawlSite.si account.
      </p>
      <p>
        <strong>Google Search Console (optional).</strong> If you connect Search Console, we ask for read-only access
        (the <code>webmasters.readonly</code> scope) and the connected Google account&apos;s email address. We use this access only
        to show you, inside your CrawlSite.si dashboard, the search performance of the websites you choose: clicks,
        impressions, click-through rate, positions, search queries and pages. We use that data to point out pages and
        queries to improve, and, when you ask, to have AI write suggested titles, descriptions and answers for those pages.
      </p>
      <ul>
        <li>
          <strong>What we store:</strong> an encrypted OAuth refresh token, the connected Google account&apos;s email address
          and the Search Console property you chose for each website. Search Console performance data is read from Google
          each time you open SEO analytics and is not stored in our database.
        </li>
        <li>
          <strong>Sharing:</strong> when you ask for an AI suggestion, the relevant search queries and page content are sent
          to our AI provider (Anthropic or OpenAI) only to generate that suggestion. We do not sell Google user data, use
          it for advertising, or use it to train AI models, and we do not let others do so.
        </li>
        <li>
          <strong>Removing access:</strong> click Disconnect in SEO analytics. We revoke the access at Google and delete the
          stored token. You can also remove CrawlSite.si at{" "}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener">
            myaccount.google.com/permissions
          </a>
          . Deleting your account deletes the connection.
        </li>
      </ul>
      <p>
        CrawlSite.si&apos;s use and transfer of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>
      <h2>GitHub data</h2>
      <p>
        If you choose to apply fixes through a GitHub pull request, you install the CrawlSite.si GitHub App on the
        repositories you pick and sign in with GitHub. The app can read those repositories&apos; contents and create
        branches and pull requests in them. It can&apos;t merge pull requests or change anything outside the repositories
        you chose.
      </p>
      <ul>
        <li>
          <strong>What we store:</strong> your GitHub username, the IDs of the app installations you can access, the
          repository you chose for each website, and the pull requests we opened. We download a copy of the repository
          only while preparing a pull request and don&apos;t keep it afterwards.
        </li>
        <li>
          <strong>Sharing:</strong> titles, descriptions, robots.txt, llms.txt and schema are changed by matching the
          exact text of each fix, without AI. To add new page content such as an answer summary or FAQ section, we send
          that one page&apos;s source file to our AI provider (Anthropic or OpenAI) to write the content into it. We
          don&apos;t send the rest of your code, and the providers don&apos;t use it to train their models.
        </li>
        <li>
          <strong>Removing access:</strong> click Disconnect on the website&apos;s fixes, and uninstall the CrawlSite.si app
          in your GitHub settings under Applications. Deleting your account deletes the stored connection.
        </li>
      </ul>
      <h2>How we use it</h2>
      <p>
        To provide the service (audits, reports and suggested fixes), to process payments, to send service emails such
        as reports and password resets, and to keep the service secure. We do not sell your data.
      </p>
      <h2>Service providers</h2>
      <p>
        We use Dodo Payments for payments, an email delivery provider for transactional email, and Anthropic or
        OpenAI to generate AI-written suggestions from your page content and, if you connect it, your Search Console data. Each processes data only to provide its service
        to us.
      </p>
      <h2>Retention</h2>
      <p>
        Account data is kept while your account is open. Detailed crawl data is kept for your most recent audits; audit
        scores are kept for your history. You can delete a website without an active plan from your dashboard, or ask
        us to delete your account.
      </p>
      <h2>Your rights</h2>
      <p>
        Depending on where you live you may have the right to access, correct, export or delete your personal data.
        Contact us to exercise these rights.
      </p>
    </ProsePage>
  );
}

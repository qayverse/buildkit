import { LegalPage } from "../legal-content";
export const metadata = { title: "Privacy notice | BuildKit" };
export default function Privacy() {
  return (
    <LegalPage title="Privacy notice">
      <section>
        <h2>Information used by the service</h2>
        <p>
          Depending on the features used, BuildKit processes account identity,
          workspace membership, business profiles, uploaded documents and
          reviewed rates, tool configuration, customer inquiry details, consent
          records, usage events and billing references.
        </p>
      </section>
      <section>
        <h2>Why information is used</h2>
        <p>
          Information supports sign-in, workspace authorization, saving tools,
          calculating estimates, delivering inquiries and notifications,
          managing subscriptions and investigating service failures or abuse.
          The final notice must document the operator’s applicable legal basis
          for each purpose.
        </p>
      </section>
      <section>
        <h2>Workspace and service providers</h2>
        <p>
          Workspace data is available to authorized members according to their
          roles. Published tool configuration and information intentionally
          submitted through public tools have different audiences from private
          drafts. Depending on enabled features, identity, hosting, storage,
          email, AI and payment providers may process information. The operator
          must approve the provider list, processing locations and transfer
          safeguards before launch.
        </p>
      </section>
      <section>
        <h2>Browser storage and sessions</h2>
        <p>
          Authentication uses session cookies. Business tools and workspace
          records are saved on the server rather than using browser storage as
          their source of truth. Device preferences may use local storage.
          Clearing browser data does not delete server records.
        </p>
      </section>
      <section>
        <h2>Retention and deletion</h2>
        <p>
          Workspace records, security logs, uploaded files, backups and billing
          records can have different retention requirements. The operator must
          approve and disclose retention periods or criteria, backup expiry and
          deletion exceptions. This draft does not promise immediate deletion
          from every backup.
        </p>
      </section>
      <section>
        <h2>Your requests</h2>
        <p>
          Ask the business that collected your inquiry about access, correction
          or deletion. Account holders should use the agreed workspace support
          channel for requests concerning their account. Identity and authority
          must be checked before data is disclosed or deleted. Rights, response
          periods and complaint routes depend on the applicable jurisdiction.
        </p>
      </section>
      <section>
        <h2>Contact and final approval</h2>
        <p>
          The responsible operator, public privacy contact, jurisdiction and
          effective date remain pending owner review. Do not treat this draft as
          a finalized privacy notice for public data collection.
        </p>
      </section>
    </LegalPage>
  );
}

import { LegalPage } from "../legal-content";
export const metadata = { title: "Terms of service | BuildKit" };
export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <section>
        <h2>Using BuildKit</h2>
        <p>
          BuildKit provides workspace tools for creating interactive estimates,
          reviewing business rates and managing customer inquiries. Use the
          service only for lawful business purposes and with permission to use
          the data you upload.
        </p>
      </section>
      <section>
        <h2>Accounts and workspace access</h2>
        <p>
          Keep account credentials private. Workspace owners manage invitations,
          roles and access. Do not access another workspace without permission,
          bypass usage controls or upload malicious content. Notify your
          workspace owner if you suspect an account or invitation has been
          compromised.
        </p>
      </section>
      <section>
        <h2>Your content and customer information</h2>
        <p>
          You retain responsibility for your business content and the
          permissions needed to process customer information. Provide customers
          with an appropriate privacy notice and collect any required consent.
          Upload only information needed for the intended tool.
        </p>
      </section>
      <section>
        <h2>Prices and publication</h2>
        <p>
          Review extracted rates, calculations, currency, rounding and customer
          outputs before approval and publication. AI suggestions and document
          extraction require human review. Changing a rate card or private draft
          does not by itself publish new customer prices. The business providing
          an estimate is responsible for its accuracy and any final quotation.
        </p>
      </section>
      <section>
        <h2>Plans, billing and ending use</h2>
        <p>
          Review the displayed plan, price and checkout terms before purchasing.
          Workspace owners control subscription management. Do not assume that
          closing a browser ends a subscription or deletes server records.
          Confirm cancellation and deletion through the relevant account or
          workspace process.
        </p>
      </section>
      <section>
        <h2>Availability and legal terms</h2>
        <p>
          Service availability, limitations of liability, refund rights,
          suspension procedures, dispute handling and governing law must be
          approved for the operator and jurisdictions served. This draft does
          not create an uptime commitment, waive mandatory consumer rights or
          replace a signed agreement.
        </p>
      </section>
      <section>
        <h2>Operator and contact</h2>
        <p>
          The service operator, registered address and public support contact
          have not yet been approved for this notice. Ask your workspace owner
          for the existing agreed support channel. This draft must be finalized
          before public contractual use.
        </p>
      </section>
    </LegalPage>
  );
}

import { useRef, useState } from "react";
import { Copy, ExternalLink, Code2, QrCode, Link2 } from "lucide-react";
import { Dropdown } from "../dropdown";
import { Button } from "../controls";

export type Distribution = {
  allowedEmbedOrigins: string[];
  versionNumber: number;
  publicUrl: string;
  embedScript: string;
  iframeCode: string;
  qrDestinationUrl: string;
};
export function ShareField({
  label,
  value,
  code = false,
}: {
  label: string;
  value: string;
  code?: boolean;
}) {
  const [message, setMessage] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="share-field">
      <div>
        <strong>{label}</strong>
        <Button
          variant="outline"
          aria-label={"Copy " + label}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setMessage("Copied");
            } catch {
              field.current?.focus();
              field.current?.select();
              setMessage("Selected. Copy with Ctrl+C or ⌘C.");
            }
          }}
        >
          <Copy size={15} /> Copy
        </Button>
      </div>
      <textarea
        aria-label={label}
        ref={field}
        rows={code ? 4 : 1}
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
      />
      {message && <small role="status">{message}</small>}
    </div>
  );
}
const platforms = {
  WordPress: [
    "Edit the page and add a Custom HTML block.",
    "Paste the code into the block. Update the page and open the published site. If WordPress strips scripts, try the iframe.",
  ],
  Shopify: [
    "Go to Online Store > Themes > Customize. Open the page template where you want the tool.",
    "Add a Custom Liquid section and paste the code. Save, then visit your storefront.",
  ],
  Webflow: [
    "Open the Designer and drag a Code Embed element into the page.",
    "Paste the code, save the embed and publish the site.",
  ],
  Squarespace: [
    "Edit a page, add a Code block and choose HTML. Turn off Display Source.",
    "Paste the code and save the page. Some plans restrict scripts and iframes.",
  ],
  Wix: [
    "In the editor, choose Add Elements > Embed Code > Embed HTML.",
    "Paste the iframe and adjust its height. Wix may use a separate frame domain. If blocked, use a button linking to your public tool.",
  ],
  "Custom HTML": [
    "Open the page in your website editor. Find the HTML section where the calculator should appear.",
    "Paste the code once inside the page body, save and publish.",
  ],
  "Link only": [
    "Add a button or link to your page and label it Get an estimate.",
    "Paste the public link as its destination. Save and test it. No website approval is needed.",
  ],
};
type Platform = keyof typeof platforms;
export function SharePanel({
  delivery,
  canPublish,
}: {
  delivery: Distribution;
  canPublish: boolean;
}) {
  const [platform, setPlatform] = useState<Platform>("WordPress");
  const [iframe, setIframe] = useState(false);
  const [tab, setTab] = useState("Public link");
  const local = ["localhost", "127.0.0.1", "app.buildkit.local"].includes(
    new URL(delivery.publicUrl).hostname,
  );
  const sites = delivery.allowedEmbedOrigins;
  const instructions = platforms[platform];
  return (
    <section
      id="live-sharing"
      tabIndex={-1}
      className="panel share-panel"
      aria-label="Share and embed"
    >
      <div className="share-heading">
        <h2>
          Share &amp; embed{" "}
          {delivery.versionNumber > 0 && (
            <small>Live v{delivery.versionNumber}</small>
          )}
        </h2>
        <a href={delivery.publicUrl} target="_blank" rel="noopener noreferrer">
          Open live tool <ExternalLink size={15} />
        </a>
      </div>
      {local && (
        <p role="alert">
          This address is local. Ask the workspace administrator to configure
          the public site before sharing.
        </p>
      )}
      <div className="share-tabs" role="group" aria-label="Sharing method">
        {[
          { name: "Public link", Icon: Link2 },
          { name: "Website embed", Icon: Code2 },
          { name: "QR code", Icon: QrCode },
        ].map(({ name, Icon }) => {
          return (
            <button
              type="button"
              key={name}
              aria-pressed={name === tab}
              onClick={() => setTab(name)}
            >
              <Icon size={16} />
              {name}
            </button>
          );
        })}
      </div>
      {tab === "Public link" ? (
        <>
          <p>
            Send this link to customers. It stays the same when you update the
            live version.
          </p>
          <ShareField label="Public link" value={delivery.publicUrl} />
        </>
      ) : tab === "QR code" ? (
        <>
          <p>
            Open the QR link in Chrome. Choose{" "}
            <strong>Share &gt; Create QR code</strong> from the address bar or
            browser menu, then download the image. Scan it with your phone
            before printing.
          </p>
          <a
            href={delivery.qrDestinationUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open QR link <ExternalLink size={15} />
          </a>
          <ShareField
            label="QR destination"
            value={delivery.qrDestinationUrl}
          />
        </>
      ) : (
        <>
          <Dropdown
            label="Website platform"
            value={platform}
            options={Object.keys(platforms)}
            onChange={(v) => {
              if (Object.hasOwn(platforms, v)) {
                setPlatform(v as Platform);
                setIframe(v === "Wix" || v === "Squarespace");
              }
            }}
          />
          {platform !== "Link only" && (
            <div className="share-sites">
              <strong>
                {sites.length
                  ? "Approved websites"
                  : "Allow your website first"}
              </strong>
              {sites.length ? (
                <ul>
                  {sites.map((site) => (
                    <li key={site}>{site}</li>
                  ))}
                </ul>
              ) : null}
              {canPublish ? (
                <p>
                  Enter your website address below, including www if used. Keep
                  existing websites on separate lines. Select the live version
                  and choose <strong>Update live tool</strong>.
                </p>
              ) : (
                <p>Ask an owner or admin to approve your website.</p>
              )}
              {canPublish && (
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById("embed-sites")?.focus()
                  }
                >
                  Manage websites
                </button>
              )}
            </div>
          )}
          <ol>
            {instructions.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {platform === "Link only" ? (
            <ShareField label="Public link" value={delivery.publicUrl} />
          ) : (
            <>
              <div className="share-tabs" role="group" aria-label="Code format">
                <button
                  type="button"
                  aria-pressed={!iframe}
                  onClick={() => setIframe(false)}
                >
                  Script
                </button>
                <button
                  type="button"
                  aria-pressed={iframe}
                  onClick={() => setIframe(true)}
                >
                  Iframe
                </button>
              </div>
              <ShareField
                key={iframe ? "iframe" : "script"}
                label={iframe ? "Iframe" : "Embed script"}
                code
                value={iframe ? delivery.iframeCode : delivery.embedScript}
              />
              <p>
                Test on your published website, including mobile. If your editor
                blocks custom code, choose Link only above.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

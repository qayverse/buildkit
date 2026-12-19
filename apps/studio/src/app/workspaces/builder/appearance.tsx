import Link from "next/link";
import { LockKeyhole, Monitor, Tablet, Smartphone } from "lucide-react";

const devices = [
  ["Desktop", Monitor],
  ["Tablet", Tablet],
  ["Mobile", Smartphone],
] as const;
export function DeviceSwitch({
  device,
  change,
}: {
  device: string;
  change: (device: string) => void;
}) {
  return (
    <div className="device-switch" role="group" aria-label="Preview size">
      {devices.map(([label, Icon]) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={device === label}
          onClick={() => change(label)}
        >
          <Icon size={17} />
        </button>
      ))}
    </div>
  );
}
const colors = [
  ["primaryColor", "Primary color", "Buttons and estimate totals", "#111827"],
  [
    "accentColor",
    "Accent color",
    "Checkboxes and selection controls",
    "#2563EB",
  ],
] as const;
export function BrandSettings({
  branding,
  disabled,
  canRemove,
  change,
  workspace,
}: {
  branding: Record<string, unknown>;
  disabled: boolean;
  canRemove?: boolean;
  workspace: string;
  change: (value: Record<string, unknown>) => void;
}) {
  return (
    <div className="brand-controls">
      {colors.map(([key, title, hint, fallback]) => {
        const value = String(branding[key] ?? fallback);
        return (
          <label key={key} className="brand-swatch">
            <input
              type="color"
              aria-label={title}
              disabled={disabled}
              value={value}
              onChange={(event) =>
                change({ ...branding, [key]: event.target.value })
              }
            />
            <span>
              <strong>{title}</strong> <code>{value.toUpperCase()}</code>
              <small>{hint}</small>
            </span>
          </label>
        );
      })}
      <div className="branding-toggle">
        <label>
          <input
            type="checkbox"
            disabled={disabled || !canRemove}
            checked={!canRemove || branding.showPoweredBy !== false}
            onChange={(event) =>
              change({ ...branding, showPoweredBy: event.target.checked })
            }
          />
          Show Powered by BuildKit
        </label>
        {canRemove === undefined ? (
          <small>Checking plan…</small>
        ) : (
          !canRemove && (
            <Link
              href={"/billing?workspace=" + workspace}
              target="_blank"
              rel="noopener"
              aria-describedby="brand-access"
            >
              <LockKeyhole size={14} /> Upgrade to unlock
              <span role="tooltip" id="brand-access">
                Remove BuildKit branding on Business, Agency or White-label.
              </span>
            </Link>
          )
        )}
      </div>
    </div>
  );
}

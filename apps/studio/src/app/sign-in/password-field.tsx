"use client";
import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field } from "../controls";
export function PasswordField(
  props: Omit<ComponentProps<typeof Field>, "type" | "trailing">,
) {
  const [visible, show] = useState(false);
  const auto = useId();
  const id = props.id ?? auto;
  return (
    <Field
      {...props}
      id={id}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          className="auth-password-toggle"
          aria-label={(visible ? "Hide " : "Show ") + props.label.toLowerCase()}
          aria-pressed={visible}
          aria-controls={id}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      }
    />
  );
}

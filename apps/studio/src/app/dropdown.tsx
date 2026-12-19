"use client";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
export type DropdownOption =
  string | { value: string; label: string; disabled?: boolean };

type Props = {
  label: string;
  value: string;
  options: readonly DropdownOption[];
  placeholder?: string;
  required?: boolean;
  name?: string;
  onChange: (value: string) => void;
  icon?: LucideIcon;
  compact?: boolean;
  disabled?: boolean;
};
export function Dropdown({
  label,
  value,
  options,
  onChange,
  icon: Icon,
  compact = false,
  disabled = false,
  placeholder = "Choose an option",
  required = false,
  name,
}: Props) {
  const id = useId();
  const items = options.map((option) =>
    typeof option === "string"
      ? { value: option, label: option, disabled: false }
      : option,
  );
  const emptyValue = `empty-${id}`;
  const hasEmptyOption = items.some((option) => option.value === "");
  const [dir, setDir] = useState<"ltr" | "rtl">("ltr");
  return (
    <div className={compact ? "drop compact" : "drop"}>
      <span id={id} className={compact ? "sr-only" : "drop-label"}>
        {label}
      </span>
      {name && (
        <input type="hidden" name={name} value={value} disabled={disabled} />
      )}
      <Select.Root
        disabled={disabled}
        required={required}
        dir={dir}
        onOpenChange={(open) => {
          if (open)
            setDir(document.documentElement.dir === "rtl" ? "rtl" : "ltr");
        }}
        value={value || (hasEmptyOption ? emptyValue : "")}
        onValueChange={(next) => onChange(next === emptyValue ? "" : next)}
      >
        <Select.Trigger
          className="drop-trigger"
          aria-labelledby={id}
          aria-required={required || undefined}
        >
          {Icon && <Icon aria-hidden />}
          <Select.Value placeholder={placeholder} />
          <Select.Icon asChild>
            <ChevronDown aria-hidden />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            className="drop-menu"
            position="popper"
            align={compact ? "end" : "start"}
            sideOffset={6}
            collisionPadding={12}
          >
            <Select.ScrollUpButton className="drop-scroll">
              <ChevronUp />
            </Select.ScrollUpButton>
            <Select.Viewport className="drop-viewport">
              {items.map((option) => (
                <Select.Item
                  className="drop-option"
                  key={option.value}
                  value={option.value || emptyValue}
                  disabled={option.disabled}
                >
                  <Select.ItemText>
                    <span className="drop-option-label">{option.label}</span>
                  </Select.ItemText>
                  <Select.ItemIndicator className="drop-check">
                    <Check />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
            <Select.ScrollDownButton className="drop-scroll">
              <ChevronDown />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

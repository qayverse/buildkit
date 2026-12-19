"use client";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
type Props = {
  label: string;
  value: string;
  options: readonly string[];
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
}: Props) {
  const id = useId();
  const [dir, setDir] = useState<"ltr" | "rtl">("ltr");
  return (
    <div className={compact ? "drop compact" : "drop"}>
      <span id={id} className={compact ? "sr-only" : "drop-label"}>
        {label}
      </span>
      <Select.Root
        disabled={disabled}
        dir={dir}
        onOpenChange={(open) => {
          if (open)
            setDir(document.documentElement.dir === "rtl" ? "rtl" : "ltr");
        }}
        value={value}
        onValueChange={onChange}
      >
        <Select.Trigger className="drop-trigger" aria-labelledby={id}>
          {Icon && <Icon aria-hidden />}
          <Select.Value />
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
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item
                  className="drop-option"
                  key={option}
                  value={option}
                >
                  <Select.ItemText>{option}</Select.ItemText>
                  <Select.ItemIndicator>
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

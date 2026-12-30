"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { usePreferences } from "@/providers/preferences-provider";
import {
  dropdownMenuClassName,
  dropdownOptionClassName,
} from "@/components/ui/dropdown-classes";

type SelectOption = {
  value: string;
  label: string;
  disabled: boolean;
  key: string;
};

function getSelectOptions(
  children: React.ReactNode,
  translate: (text: string) => string,
  groupDisabled = false,
): SelectOption[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement(child)) return [];

    if (child.type === React.Fragment) {
      const fragment = child as React.ReactElement<{
        children?: React.ReactNode;
      }>;
      return getSelectOptions(
        fragment.props.children,
        translate,
        groupDisabled,
      );
    }

    if (child.type === "optgroup") {
      const group = child as React.ReactElement<
        React.OptgroupHTMLAttributes<HTMLOptGroupElement>
      >;
      return getSelectOptions(
        group.props.children,
        translate,
        groupDisabled || Boolean(group.props.disabled),
      );
    }

    if (child.type !== "option") return [];

    const option =
      child as React.ReactElement<
        React.OptionHTMLAttributes<HTMLOptionElement>
      >;
    const optionText =
      typeof option.props.children === "string"
        ? option.props.children
        : typeof option.props.children === "number"
          ? String(option.props.children)
          : "";
    const label = translate(option.props.label ?? optionText);
    const optionValue = option.props.value;
    const value =
      typeof optionValue === "string"
        ? optionValue
        : optionValue === undefined
          ? translate(optionText)
          : String(optionValue);

    return [
      {
        value,
        label,
        disabled: groupDisabled || Boolean(option.props.disabled),
        key: option.key ?? value,
      },
    ];
  });
}

function Select({
  className,
  children,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "aria-errormessage": ariaErrorMessage,
  id,
  value,
  defaultValue,
  onChange,
  onBlur,
  onFocus,
  onInvalid,
  disabled = false,
  multiple = false,
  required,
  autoFocus,
  tabIndex,
  style,
  ref: forwardedRef,
  ...nativeProps
}: React.ComponentProps<"select">) {
  const { t } = usePreferences();
  const selectRef = React.useRef<HTMLSelectElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const options = React.useMemo(
    () => getSelectOptions(children, t),
    [children, t],
  );
  const normalizedValue = Array.isArray(value)
    ? value.map(String)
    : value === undefined
      ? undefined
      : String(value);
  const normalizedDefaultValue = Array.isArray(defaultValue)
    ? defaultValue.map(String)
    : defaultValue === undefined
      ? undefined
      : String(defaultValue);
  const [internalValue, setInternalValue] = React.useState<
    string | readonly string[]
  >(() => {
    const initialValue =
      normalizedDefaultValue ?? (multiple ? [] : options[0]?.value ?? "");
    return Array.isArray(initialValue) ? [...initialValue] : initialValue;
  });
  const selectedValue = normalizedValue ?? internalValue;
  const selectedValues = Array.isArray(selectedValue)
    ? selectedValue
    : selectedValue
      ? [selectedValue]
      : [];
  const singleValue = Array.isArray(selectedValue)
    ? (selectedValue[0] ?? "")
    : selectedValue;
  const selectedOptions = options.filter((option) =>
    selectedValues.includes(option.value),
  );
  const selectedLabel = multiple
    ? selectedOptions.map((option) => option.label).join(", ")
    : (options.find((option) => option.value === singleValue)?.label ?? "");
  const listboxId = React.useId();
  const selectedActiveIndex = options.findIndex(
    (option) => selectedValues.includes(option.value) && !option.disabled,
  );

  const setSelectRef = React.useCallback(
    (element: HTMLSelectElement | null) => {
      selectRef.current = element;
      if (typeof forwardedRef === "function") {
        forwardedRef(element);
      } else if (forwardedRef) {
        forwardedRef.current = element;
      }
    },
    [forwardedRef],
  );

  const localizedChildren = React.Children.map(children, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child) || child.type !== "option") {
      return child;
    }

    return typeof child.props.children === "string"
      ? React.cloneElement(child, { children: t(child.props.children) })
      : child;
  });

  const openList = () => {
    setActiveIndex(
      selectedActiveIndex >= 0
        ? selectedActiveIndex
        : Math.max(0, options.findIndex((option) => !option.disabled)),
    );
    setIsOpen(true);
  };

  const selectOption = (option: SelectOption) => {
    if (option.disabled) return;

    const nextValue = multiple
      ? selectedValues.includes(option.value)
        ? selectedValues.filter((selected) => selected !== option.value)
        : [...selectedValues, option.value]
      : option.value;

    setInternalValue(nextValue);
    const nativeSelect = selectRef.current;
    if (nativeSelect) {
      if (multiple && Array.isArray(nextValue)) {
        for (const nativeOption of Array.from(nativeSelect.options)) {
          nativeOption.selected = nextValue.includes(nativeOption.value);
        }
      } else if (typeof nextValue === "string") {
        nativeSelect.value = nextValue;
      }
      nativeSelect.dispatchEvent(new Event("change", { bubbles: true }));
    }

    if (!multiple) setIsOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openList();
        return;
      }

      const direction = event.key === "ArrowDown" ? 1 : -1;
      for (let offset = 1; offset <= options.length; offset += 1) {
        const nextIndex =
          (activeIndex + direction * offset + options.length) % options.length;
        if (!options[nextIndex]?.disabled) {
          setActiveIndex(nextIndex);
          break;
        }
      }
    } else if (event.key === "Home" && isOpen) {
      event.preventDefault();
      const firstEnabledIndex = options.findIndex((option) => !option.disabled);
      if (firstEnabledIndex >= 0) setActiveIndex(firstEnabledIndex);
    } else if (event.key === "End" && isOpen) {
      event.preventDefault();
      const lastEnabledIndex = options.reduce(
        (lastIndex, option, index) =>
          option.disabled ? lastIndex : index,
        -1,
      );
      if (lastEnabledIndex >= 0) setActiveIndex(lastEnabledIndex);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!isOpen) {
        openList();
      } else if (options[activeIndex]) {
        selectOption(options[activeIndex]);
      }
    }
  };

  return (
    <div className="relative w-full min-w-0">
      <select
        {...nativeProps}
        ref={setSelectRef}
        id={id ? `${id}-native` : undefined}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        onBlur={onBlur}
        onFocus={(event) => {
          onFocus?.(event);
          triggerRef.current?.focus();
        }}
        onInvalid={(event) => {
          onInvalid?.(event);
          triggerRef.current?.focus();
        }}
        disabled={disabled}
        multiple={multiple}
        required={required}
        aria-hidden="true"
        tabIndex={-1}
        data-slot="select-native"
        className="sr-only"
      >
        {localizedChildren}
      </select>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel ? t(ariaLabel) : ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-errormessage={ariaErrorMessage}
        aria-required={required}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={
          isOpen && options[activeIndex]
            ? `${listboxId}-option-${activeIndex}`
            : undefined
        }
        disabled={disabled}
        autoFocus={autoFocus}
        tabIndex={tabIndex}
        title={nativeProps.title}
        style={style}
        data-slot="select"
        className={cn(
          "h-10 w-full min-w-0 gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-70 aria-invalid:border-destructive",
          className,
          "flex flex-row justify-between",
          multiple ? "items-start" : "items-center",
        )}
        onFocus={() => {
          selectRef.current?.dispatchEvent(
            new FocusEvent("focusin", { bubbles: true }),
          );
        }}
        onBlur={() => {
          selectRef.current?.dispatchEvent(
            new FocusEvent("focusout", { bubbles: true }),
          );
          setIsOpen(false);
        }}
        onClick={() => {
          if (!disabled) {
            if (isOpen) setIsOpen(false);
            else openList();
          }
        }}
        onKeyDown={handleKeyDown}
      >
        <span
          className={cn(
            "min-w-0 flex-1 text-left",
            selectedLabel ? "truncate" : "text-muted-foreground",
          )}
        >
          {selectedLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={16}
          className={cn(
            "shrink-0 transition-transform",
            isOpen && "rotate-180",
          )}
        />
      </button>
      {isOpen ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${ariaLabel ? t(ariaLabel) : selectedLabel || "Select"} options`}
          aria-multiselectable={multiple || undefined}
          className={dropdownMenuClassName}
        >
          {options.map((option, index) => {
            const isSelected = selectedValues.includes(option.value);
            const isActive = index === activeIndex;
            return (
              <li
                key={option.key}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => {
                  if (!option.disabled) setActiveIndex(index);
                }}
                onClick={() => selectOption(option)}
                className={cn(
                  dropdownOptionClassName,
                  option.disabled
                    ? "cursor-not-allowed opacity-50"
                    : "cursor-pointer",
                  isActive || (multiple && isSelected)
                    ? "bg-muted text-foreground"
                    : "text-foreground hover:bg-muted",
                  "flex items-center justify-between gap-2",
                )}
              >
                <span className="min-w-0 flex-1">{option.label}</span>
                {multiple && isSelected ? (
                  <Check aria-hidden="true" size={16} className="shrink-0" />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export { Select };

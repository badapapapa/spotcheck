import type { ComponentPropsWithoutRef } from "react";

type Props = Omit<
  ComponentPropsWithoutRef<"input">,
  "value" | "onChange" | "onInputCapture"
> & {
  value: string;
  /** Called with the field's new text on every change. */
  onText: (text: string) => void;
};

/**
 * An input whose text is held by its parent, and which never loses a key.
 *
 * A key press reaches React in two passes: down to the field, then back up,
 * where onChange runs. New rates arriving just then can redraw the page
 * between the two. That puts the old text back before onChange reads the
 * field, and the key is lost. Reading it on the way down is always in time.
 *
 * onChange stays for a change that comes without an input event, and does
 * nothing when the text has already been read.
 */
export function TextInput({ value, onText, ...props }: Props) {
  return (
    <input
      {...props}
      value={value}
      onInputCapture={(e) => onText(e.currentTarget.value)}
      onChange={(e) => {
        if (e.target.value !== value) onText(e.target.value);
      }}
    />
  );
}

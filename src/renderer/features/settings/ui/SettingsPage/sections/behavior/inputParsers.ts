// Input parsers for settings behavior section numeric controls.
export const parseNumberInput = (
  value: string
): number | null => {
  const parsed = Number(value);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return parsed;
};

export const runNumberInputChange = (
  value: string,
  onChange: (nextValue: number) => void,
  inputElement?: HTMLInputElement
): void => {
  if (
    inputElement &&
    (inputElement.validity.badInput ||
      inputElement.validity.rangeUnderflow ||
      inputElement.validity.rangeOverflow)
  ) {
    return;
  }
  const parsedValue = parseNumberInput(value);
  if (parsedValue === null) {
    return;
  }
  onChange(parsedValue);
};

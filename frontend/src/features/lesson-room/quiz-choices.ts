export function toggleChoice(current: number[], choice: number) {
  return current.includes(choice)
    ? current.filter((value) => value !== choice)
    : [...current, choice];
}

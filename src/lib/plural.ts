/** `plural(1, "slide")` is "1 slide"; `plural(3, "slide")` is "3 slides". */
export function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export function unixToLocalDateTimeInputValue(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localDateTimeInputValueToUnix(value: string): number {
  const ms = new Date(value).getTime();
  return Math.floor(ms / 1000);
}

export function formatUnix(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString();
}


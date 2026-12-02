export function transferWindow(date: Date) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  if (month === 0 || month === 6) {
    return { open: true, nextOpening: null, closesOn: new Date(Date.UTC(year, month, 31)) };
  }
  return {
    open: false,
    nextOpening: month < 6 ? new Date(Date.UTC(year, 6, 1)) : new Date(Date.UTC(year + 1, 0, 1)),
    closesOn: null,
  };
}

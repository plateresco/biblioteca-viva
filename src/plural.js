// «1 día», no «1 días».
export const pl = (n, uno, varios) => `${n} ${String(n).trim() === '1' ? uno : varios}`;

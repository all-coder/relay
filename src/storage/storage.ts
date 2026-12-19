// Metro resolves the platform implementation. This fallback also describes its public contract.
export async function readSnapshot(): Promise<string | null> { throw new Error('Storage is unavailable on this platform.'); }
export async function writeSnapshot(_value: string): Promise<void> { throw new Error('Storage is unavailable on this platform.'); }

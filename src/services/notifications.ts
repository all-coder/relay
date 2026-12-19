// Metro selects .native.ts or .web.ts; no native notification imports enter the web bundle.
export async function requestNotificationPermission(): Promise<boolean> { return false; }
export async function showLocalNotification(_title: string, _body: string): Promise<string | null> { return null; }
export async function cancelNotification(_id: string): Promise<void> {}

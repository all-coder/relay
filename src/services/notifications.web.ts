import { useApp } from '@/store/app';
export async function requestNotificationPermission(): Promise<boolean> { useApp.getState().notify('Browser notifications unavailable. Alerts appear in Activity.'); return false; }
export async function showLocalNotification(_title: string, _body: string): Promise<string | null> { return null; }
export async function cancelNotification(_id: string): Promise<void> {}

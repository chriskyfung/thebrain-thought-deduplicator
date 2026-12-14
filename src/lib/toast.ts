import { toast } from 'sonner';

export type ToastType = 'success' | 'error' | 'info';

export function showNotification(title: string, message: string, type: ToastType = 'info'): void {
  switch (type) {
    case 'success':
      toast.success(title, { description: message });
      break;
    case 'error':
      toast.error(title, { description: message });
      break;
    case 'info':
    default:
      toast.info(title, { description: message });
      break;
  }
}

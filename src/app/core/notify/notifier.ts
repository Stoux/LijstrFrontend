import { Injectable } from '@angular/core';
import { toast } from '@spartan-ng/brain/sonner';

@Injectable({ providedIn: 'root' })
export class Notifier {
  error(message: string): void {
    toast.error(message);
  }

  success(message: string): void {
    toast.success(message);
  }

  /** The undo bar: a message with one action, long enough to change your mind. */
  undoable(message: string, label: string, onUndo: () => void): void {
    toast(message, { duration: 8000, action: { label, onClick: () => onUndo() } });
  }
}

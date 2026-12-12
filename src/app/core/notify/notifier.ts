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
}

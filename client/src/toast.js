import { useEffect } from 'react';

// tiny toast system: any page can call showToast, the Toaster in the layout shows it
export function showToast(message, type = 'success') {
  window.dispatchEvent(new CustomEvent('ps-toast', { detail: { message, type } }));
}

// shows a toast every time the message changes to something non-empty
export function useToastOn(message, type = 'success') {
  useEffect(() => {
    if (message) showToast(message, type);
  }, [message, type]);
}

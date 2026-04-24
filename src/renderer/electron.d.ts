export {}

declare global {
  interface Window {
    electronAPI: {
      /** Send text intent to the main process engine */
      sendIntent: (text: string) => void

      /** Register a one-time listener for intent results from main */
      onIntentResult: (callback: (actions: string[], sessionIndex: number) => void) => void

      /** Ask main process to resize the Electron window */
      resizeWindow: (height: number) => void

      /** Fetch recent session history from memory.json */
      getHistory: () => Promise<{ intent: string; timestamp: string }[]>

      /** Generic send (legacy) */
      send: (channel: string, data?: unknown) => void

      /** Generic receive (legacy) */
      on: (channel: string, callback: (...args: unknown[]) => void) => void
    }
  }
}

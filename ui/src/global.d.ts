
export {};

declare global {
  interface Window {
    djangoAuthenticated: string;
  }
}

declare module 'react-cookies';

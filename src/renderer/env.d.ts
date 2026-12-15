/// <reference types="vite/client" />

import type { OccApi } from "@shared/types";

declare global {
  interface Window {
    occ: OccApi;
  }
}

export {};

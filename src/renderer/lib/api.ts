import type { OccApi } from "@shared/types";

declare global {
  interface Window {
    occ: OccApi;
  }
}

export const api: OccApi = window.occ;

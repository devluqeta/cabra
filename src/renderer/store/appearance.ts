import { create } from "zustand";
import { persist } from "zustand/middleware";

interface AppearanceState {
  /** Mascote flutuante visível sobre a interface. */
  mascotVisible: boolean;
  setMascotVisible: (value: boolean) => void;
}

export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      mascotVisible: true,
      setMascotVisible: (mascotVisible) => set({ mascotVisible }),
    }),
    { name: "cabra.appearance" },
  ),
);

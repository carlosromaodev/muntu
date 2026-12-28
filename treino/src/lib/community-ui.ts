import { create } from 'zustand';

/** Estado de apresentação apenas: a navegação global cede espaço à ilha no chat. */
export const useCommunityUI = create<{
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
}>((set) => ({
  chatOpen: false,
  setChatOpen: (chatOpen) => set({ chatOpen }),
}));

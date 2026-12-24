import { createContext, useContext } from "react";

/**
 * Tracks whether a field is already rendered inside a modal. Select fields use
 * this to render their options inline instead of opening a nested native
 * Modal, which can lose focus/search state on Android while typing.
 */
export const ModalNestingContext = createContext(false);

export function useInsideModal(): boolean {
  return useContext(ModalNestingContext);
}

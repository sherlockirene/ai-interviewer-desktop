import { type ReactNode, createContext, useContext } from 'react';

export type PickerPresentation = 'native' | 'visible-options';

const PickerPresentationContext = createContext<PickerPresentation>('native');

export const PickerPresentationProvider = (props: {
  value: PickerPresentation;
  children: ReactNode;
}) => (
  <PickerPresentationContext.Provider value={props.value}>
    {props.children}
  </PickerPresentationContext.Provider>
);

export const usePickerPresentation = () =>
  useContext(PickerPresentationContext);

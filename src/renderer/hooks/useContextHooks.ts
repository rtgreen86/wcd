import { useContext } from "react";
import { StateContext, DispatchContext } from "../contexts/state-context";
import { State } from "../state/state";
import { Dispatch } from "react";

export const useStore = () => {
  const context = useContext(StateContext);
  if (context === undefined) {
    throw new Error("useStore must be used within a StateProvider");
  }
  return context;
};

export const useDispatch = () => {
  const context = useContext(DispatchContext);
  if (context === undefined) {
    throw new Error("useDispatch must be used within a StateProvider");
  }
  return context;
};


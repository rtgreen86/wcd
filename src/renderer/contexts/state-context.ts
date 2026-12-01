import { createContext } from "react";
import { State } from "../state/state";
import { Dispatch } from "react";

export const StateContext = createContext<State | undefined>(undefined);
export const DispatchContext = createContext<Dispatch<any> | undefined>(undefined);


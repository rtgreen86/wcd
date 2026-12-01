export type Marks = Record<string, string[]>;

export interface State {
  year: number;
  marks: Marks;
  isDirty: boolean;
  isLoading: boolean;
}

export const initState = (): State => ({
  year: new Date().getFullYear(),
  marks: {},
  isDirty: false,
  isLoading: false,
});


export interface Prompt {
  // Change it whenever the text changes: completed analyses are then redone.
  version: number;
  system: string;
}

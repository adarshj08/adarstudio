export type CalculatorState = { display: string; stored: number | null; operator: string | null; replace: boolean };
export const initialCalculator: CalculatorState = { display: "0", stored: null, operator: null, replace: false };
const format = (value: number) => Number.isFinite(value) ? Number(value.toPrecision(12)).toString() : "Error";
export function calculatorKey(state: CalculatorState, key: string): CalculatorState {
  if (key === "C") return { ...initialCalculator };
  if (/^[0-9.]$/.test(key)) {
    const display = state.replace || state.display === "Error" ? (key === "." ? "0." : key) : key === "." ? (state.display.includes(".") ? state.display : state.display + ".") : state.display === "0" ? key : state.display + key;
    return { ...state, display: display.slice(0, 16), replace: false };
  }
  if (key === "±") return { ...state, display: format(-Number(state.display)) };
  if (state.display === "Error") return state;
  const current = Number(state.display);
  const evaluate = () => {
    if (state.stored === null || !state.operator) return current;
    return state.operator === "+" ? state.stored + current : state.operator === "−" ? state.stored - current : state.operator === "×" ? state.stored * current : current === 0 ? NaN : state.stored / current;
  };
  if (key === "=") return { display: format(evaluate()), stored: null, operator: null, replace: true };
  if (["+", "−", "×", "÷"].includes(key)) {
    const value = state.operator && !state.replace ? evaluate() : current;
    return { display: format(value), stored: Number.isFinite(value) ? value : null, operator: Number.isFinite(value) ? key : null, replace: true };
  }
  return state;
}

export type MacFolder = { id: string; name: string; trashed: boolean };
export type FolderAction = { type: "rename"; id: string; name: string } | { type: "trash" | "restore"; id: string } | { type: "empty" };
export function updateMacFolders(folders: MacFolder[], action: FolderAction): MacFolder[] {
  if (action.type === "empty") return folders.filter(folder => !folder.trashed);
  return folders.map(folder => folder.id !== action.id ? folder : action.type === "rename" ? { ...folder, name: action.name.trim() || folder.name } : { ...folder, trashed: action.type === "trash" });
}

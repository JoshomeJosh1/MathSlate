export interface BuiltinSequence {
  /** Base name used with a subscript index: 'p' for p_n. */
  name: string;
  title: string;
  description: string;
  /**
   * The built-in function giving the same terms (catalan for C_n): results print its calls as
   * the letter's terms (catalan(k) → C_k) where the document reads the letter as this sequence.
   */
  function: string;
  /** Smallest valid index. */
  firstIndex: number;
}

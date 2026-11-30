import { makeName, type Expr } from '../parser/ast';
import { mapChildren } from '../core/walk';

/**
 * CAS results write logarithms to other bases as quotients of natural logarithms: SymPy
 * returns log_2(x) as ln(x)/ln(2), and log(2) as ln(2)/ln(10). This turns such a quotient back
 * into the logarithm: (… ln u …)/ln b → … log_b(u) …, and base 10 into log(u). Only a quotient
 * whose denominator is a single ln b (b neither e nor 1) and whose numerator is a product with
 * an ln factor: 1/(x ln 10), the derivative of log x, stays as it is.
 */
export function logBases(e: Expr): Expr {
  const m = mapChildren(e, logBases);
  if (m.kind !== 'binary' || m.op !== 'div') return m;
  const base = lnArgument(m.right);
  if (!base || isConstant(base, 'e') || isNumber(base, '1')) return m;
  return withLog(m.left, base) ?? m;
}

function lnArgument(e: Expr): Expr | null {
  return e.kind === 'call' && e.fn.base === 'ln' && e.args.length === 1
    ? (e.args[0] ?? null)
    : null;
}

const isNumber = (e: Expr, value: string) => e.kind === 'num' && e.value === value;
const isConstant = (e: Expr, id: string) => e.kind === 'constant' && e.id === id;

/** `e` (a product, possibly negated) with its first ln factor replaced by a log to `base`. */
function withLog(e: Expr, base: Expr): Expr | null {
  const u = lnArgument(e);
  if (u) {
    const args = isNumber(base, '10') ? [u] : [u, base];
    return { kind: 'call', fn: makeName('log'), args, span: e.span };
  }
  if (e.kind === 'neg') {
    const arg = withLog(e.arg, base);
    return arg && { ...e, arg };
  }
  if (e.kind === 'binary' && e.op === 'mul') {
    const left = withLog(e.left, base);
    if (left) return { ...e, left };
    const right = withLog(e.right, base);
    return right && { ...e, right };
  }
  return null;
}

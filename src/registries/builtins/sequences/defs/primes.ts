import type { BuiltinSequence } from '../types';

const primes: BuiltinSequence = {
  name: 'p',
  title: 'Primes',
  description: 'p_n is the n-th prime: p_1 = 2, p_2 = 3, p_3 = 5, …',
  function: 'prime',
  firstIndex: 1,
};

export default primes;

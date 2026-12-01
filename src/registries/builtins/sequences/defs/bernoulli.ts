import type { BuiltinSequence } from '../types';

const bernoulli: BuiltinSequence = {
  name: 'B',
  title: 'Bernoulli numbers',
  description: 'B_n is the n-th Bernoulli number: B_0 = 1, B_1 = 1/2, B_2 = 1/6, B_3 = 0, …',
  function: 'bernoulli',
  firstIndex: 0,
};

export default bernoulli;

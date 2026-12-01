import type { BuiltinSequence } from '../types';

const harmonic: BuiltinSequence = {
  name: 'H',
  title: 'Harmonic numbers',
  description: 'H_n = 1 + 1/2 + … + 1/n: H_1 = 1, H_2 = 3/2, H_3 = 11/6, …',
  function: 'harmonic',
  firstIndex: 1,
};

export default harmonic;

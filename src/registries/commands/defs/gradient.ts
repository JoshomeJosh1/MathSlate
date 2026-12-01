import {
  isScalarField,
  runVectorCalculus,
  type Command,
  variablesParam,
  vectorCalculusTitle,
} from '../types';

const gradient: Command = {
  id: 'gradient',
  title: (ctx, args) => vectorCalculusTitle('∇', ctx, args),
  params: [variablesParam('grad')],
  slash: 'gradient',
  aliases: ['grad', 'nabla'],
  description: 'Gradient: the vector of partial derivatives (of a function, by its parameters)',
  appliesTo: ({ facts, statement }) =>
    isScalarField(facts) ? (statement.kind === 'defFunc' ? 0.7 : 0.5) : 0,
  run: (ctx, cas, args) => runVectorCalculus(ctx, cas, 'grad', args),
};

export default gradient;

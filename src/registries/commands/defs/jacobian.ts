import {
  runVectorCalculus,
  vectorField,
  type Command,
  variablesParam,
  vectorCalculusTitle,
} from '../types';

const jacobian: Command = {
  id: 'jacobian',
  title: (ctx, args) => vectorCalculusTitle('Jacobian', ctx, args),
  params: [variablesParam('jacobian')],
  slash: 'jacobian',
  description: 'Jacobian matrix: the partial derivatives of each component',
  appliesTo: ({ facts }) => (vectorField(facts) !== undefined ? 0.6 : 0),
  run: (ctx, cas, args) => runVectorCalculus(ctx, cas, 'jacobian', args),
};

export default jacobian;

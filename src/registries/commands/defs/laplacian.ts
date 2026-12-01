import {
  isScalarField,
  runVectorCalculus,
  type Command,
  variablesParam,
  vectorCalculusTitle,
} from '../types';

const laplacian: Command = {
  id: 'laplacian',
  title: (ctx, args) => vectorCalculusTitle('∇²', ctx, args),
  params: [variablesParam('laplacian')],
  slash: 'laplacian',
  description: 'Laplacian: the sum of the second partial derivatives',
  appliesTo: ({ facts }) => (isScalarField(facts) ? 0.3 : 0),
  run: (ctx, cas, args) => runVectorCalculus(ctx, cas, 'laplacian', args),
};

export default laplacian;

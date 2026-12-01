import {
  isScalarField,
  runVectorCalculus,
  type Command,
  variablesParam,
  vectorCalculusTitle,
} from '../types';

const hessian: Command = {
  id: 'hessian',
  title: (ctx, args) => vectorCalculusTitle('Hessian', ctx, args),
  params: [variablesParam('hessian')],
  slash: 'hessian',
  description: 'Hessian matrix: the second partial derivatives',
  appliesTo: ({ facts }) => (isScalarField(facts) ? 0.4 : 0),
  run: (ctx, cas, args) => runVectorCalculus(ctx, cas, 'hessian', args),
};

export default hessian;

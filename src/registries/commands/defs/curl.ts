import {
  runVectorCalculus,
  vectorField,
  type Command,
  variablesParam,
  vectorCalculusTitle,
} from '../types';

const curl: Command = {
  id: 'curl',
  title: (ctx, args) => vectorCalculusTitle('∇×', ctx, args),
  params: [variablesParam('curl')],
  slash: 'curl',
  aliases: ['rot'],
  description: 'Curl of a vector field in 3D (in 2D, the scalar curl)',
  appliesTo: ({ facts }) => {
    const n = vectorField(facts);
    return n === undefined ? 0 : n === null || n === 2 || n === 3 ? 0.5 : 0;
  },
  run: (ctx, cas, args) => runVectorCalculus(ctx, cas, 'curl', args),
};

export default curl;
